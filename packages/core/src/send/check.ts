/** What can be said while someone is still typing. No network, no waiting. */
import { accountOf, isAddress, isContract, isMany } from '../address.ts'
import { type NetworkId, RESERVE, TIME, USDC } from '../config/index.ts'
import {
  type Action,
  isRunning,
  keepsFor,
  type Memo,
  needsHelper,
  needsLastLook,
  type Send,
} from '../flow/action.ts'
import { toUnits } from '../money.ts'
import type { KnownAddress } from '../read/known.ts'
import type { Row } from '../read/rows.ts'

export type SendProblem =
  | 'no-address'
  | 'bad-address'
  | 'own-address'
  | 'no-amount'
  | 'bad-amount'
  | 'too-much'
  /** Enough in the wallet, but a payment that's still running takes some of it. */
  | 'on-its-way'
  /** Known after a look at the receiver. */
  | 'opens-with-more'
  | 'must-open-first'
  | 'cannot-receive'
  | 'needs-memo'
  /** Longer than Stellar has room for. */
  | 'bad-memo'
  /** Both an address with a number inside and a memo. Exchanges only look at one. */
  | 'two-memos'
  /** An address with a number inside, of an account that isn't there. An exchange would never give one. */
  | 'not-open'
  /** A memo goes by an ordinary payment. That can't open an address, and can't pay a contract. */
  | 'no-memo-there'
  /** The one-time address that carries a memo borrows a little XLM, and it isn't there. */
  | 'needs-xlm'
  /** Nothing is there: money sent to a contract that doesn't exist is gone. */
  | 'no-contract'
  /** This wallet's own guard, or a coin itself. Money sent there is stuck. */
  | 'would-be-stuck'
  /** An exchange only pays out from there. */
  | 'only-sends'
  | 'retired'
  /** People reported it. */
  | 'fraud'
  /** It holds money for many people, or nobody could find out. They have to say whether they were given a memo. */
  | 'ask-memo'

export interface Holding {
  id: string
  units: bigint
  /** What can leave now. */
  free: bigint
  /** Approved and on its way out. Already left out of `free`. */
  leaving?: bigint
}

/**
 * XLM that stays for as long as the address is open. Stellar's deposit for it and for each thing it keeps (`things`: coins
 * added, keys, offers), and what a later change needs.
 */
export const keptXlm = (things: number): bigint => BigInt(2 + things) * RESERVE.each + RESERVE.change
/** How much XLM can leave. */
export const freeXlm = (units: bigint, things: number, offered = 0n): bigint => {
  const kept = keptXlm(things) + offered
  return units > kept ? units - kept : 0n
}

export function parseAmount(text: string): bigint | undefined {
  try {
    return toUnits(text.trim().replace(/^\./, '0.').replace(/\.$/, ''))
  } catch {
    return undefined
  }
}

/** Where other keyboards' digits start: Arabic, Persian and Urdu, Hindi, and the wide ones of Chinese and Japanese. */
const ZEROS = [0x0660, 0x06f0, 0x0966, 0xff10]
/** The same text with its digits as 0 to 9. As long as before, so a cursor stays where it is. */
export const plainDigits = (text: string) =>
  text.replace(/\p{Nd}/gu, (c) => {
    const at = c.charCodeAt(0)
    const zero = ZEROS.find((z) => at >= z && at < z + 10)
    return zero ? `${at - zero}` : c
  })

/** What's in the amount box, as digits and one point. A comma typed by hand is a point on many keyboards. */
export const cleanAmount = (text: string): string =>
  plainDigits(text)
    .replace(/[,\u066b]/g, '.')
    .replace(/[^0-9.]/g, '')
    .replace(/^(\d*\.\d*)\..*$/, '$1')

export function checkTyped(p: {
  to: string
  amount: string
  from: string
  coin: Holding
  memo?: Memo
  /** By link, and the minute it goes back. Then nobody is named. */
  link?: number
  /** XLM that can leave. For what a one-time address borrows. */
  xlm?: bigint
}): SendProblem | undefined {
  const who = p.link ? undefined : wrongAddress(p)
  if (who) return who
  const what = {
    ...{ coin: { id: p.coin.id, code: '' }, to: p.to },
    ...(p.memo && { memo: p.memo }),
    ...(p.link && { link: p.link }),
  }
  return checkAmount({ ...p, borrows: keepsFor({ kind: 'send', amount: '0', ...what }) })
}

/** Whether they have it to give, wherever it goes. `borrows`: XLM that has to go along with it. */
export function checkAmount(p: {
  amount: string
  coin: Holding
  borrows?: bigint
  xlm?: bigint
}): SendProblem | undefined {
  const { coin, borrows = 0n } = p
  if (!p.amount) return 'no-amount'
  const units = parseAmount(p.amount)
  if (units === undefined) return 'bad-amount'
  if (units === 0n) return 'no-amount'
  if (units > coin.units) return 'too-much'
  if (
    borrows &&
    (coin.id === 'native' ? units <= coin.free && units + borrows > coin.free : borrows > (p.xlm ?? 0n))
  )
    return 'needs-xlm'
  if (units > coin.free) return units <= coin.free + (coin.leaving ?? 0n) ? 'on-its-way' : 'too-much'
  return undefined
}

function wrongAddress({
  to,
  from,
  memo,
}: {
  to: string
  from: string
  memo?: Memo
}): SendProblem | undefined {
  if (!to) return 'no-address'
  if (!isAddress(to) && !isMany(to) && !isContract(to)) return 'bad-address'
  if (accountOf(to) === from) return 'own-address'
  if (memo && isMany(to)) return 'two-memos'
  return memo && isContract(to) ? 'no-memo-there' : undefined
}

/** Every new wallet can hold these from its first minute, so whoever opens the link always has room. */
export const goesByLink = (network: NetworkId, coin: string) => coin === 'native' || coin === USDC[network]

export interface Receiver {
  opened: boolean
  /** Coins it accepts. */
  coins: string[]
  memo: boolean
  /** Who the public lists say it is. `unknown`: they couldn't be read. */
  known?: KnownAddress | 'unknown'
  /** For a contract's address: whether anything is there, and if it's one that never gives money back. */
  contract?: 'fine' | 'missing' | 'stuck'
}

const STOPS = { sends: 'only-sends', retired: 'retired', fraud: 'fraud' } as const

/** After looking the receiver up. */
export function checkReceiver(
  r: Receiver,
  coin: string,
  units: bigint,
  what?: Pick<Send, 'to' | 'memo'>,
  /** What the person was told and answered: they have no memo, or want to pay all the same. */
  said: { noMemo?: boolean; sure?: boolean } = {},
): SendProblem | undefined {
  if (r.contract)
    return r.contract === 'fine' ? undefined : r.contract === 'missing' ? 'no-contract' : 'would-be-stuck'
  const helped = what && needsHelper(what)
  const known = r.known === 'unknown' ? undefined : r.known
  if (known?.stop && !said.sure) return STOPS[known.stop]
  if ((r.memo || known?.memo === 'must') && !helped) return 'needs-memo'
  if ((r.known === 'unknown' || known?.memo === 'ask') && !helped && !said.noMemo) return 'ask-memo'
  if (what?.memo && !r.opened) return 'no-memo-there'
  // An address with a number inside goes the same way.
  if (helped && !r.opened) return 'not-open'
  if (coin === 'native') return !r.opened && units < RESERVE.opens ? 'opens-with-more' : undefined
  if (!r.opened) return 'must-open-first'
  return r.coins.includes(coin) ? undefined : 'cannot-receive'
}

/**
 * A payment that could make this one the second. `going`: the same one is still on its way. `open`: our server says it
 * never sent one to them, but its approval still works, and our word is no proof. Then any amount counts, because both
 * could arrive. `over`: the same one went out a moment ago, from this device or any other.
 */
export interface Lately {
  at: number
  is: 'going' | 'open' | 'over'
}
export function sentLately(
  what: Send,
  actions: readonly Action[],
  rows: readonly Row[],
  now: number,
): Lately | undefined {
  const units = BigInt(what.amount)
  const same = actions.filter(
    (a) =>
      a.state !== 'failed' &&
      a.what.kind === 'send' &&
      a.what.to === what.to &&
      a.what.coin.id === what.coin.id &&
      a.what.memo?.value === what.memo?.value &&
      !a.back &&
      BigInt(a.what.amount) === units,
  )
  const running = same.filter(isRunning)
  if (running.length) return { at: Math.max(...running.map((a) => a.at)), is: 'going' }
  const open = actions.filter(
    (a) =>
      needsLastLook(a) &&
      a.what.kind === 'send' &&
      // A link has an address of its own, so nobody can say that two of them are for the same person.
      (what.link ? !!a.what.link : a.what.to === what.to),
  )
  if (open.length) return { at: Math.max(...open.map((a) => a.at)), is: 'open' }
  const times = [
    ...same.map((a) => a.at),
    ...rows
      .filter(
        (r) =>
          r.kind === 'sent' &&
          r.who === what.to &&
          (!what.memo || r.memo?.value === what.memo.value) &&
          r.coin?.id === what.coin.id &&
          r.amount !== undefined &&
          toUnits(r.amount) === units,
      )
      .map((r) => r.at),
  ].filter((at) => now - at < TIME.same)
  return times.length ? { at: Math.max(...times), is: 'over' } : undefined
}

/** What Stellar has room for, as text. */
const MEMO_BYTES = 28
const LARGEST = 2n ** 64n - 1n

/**
 * The memo as it will travel. Digits can go as a number or as text, and some exchanges only read one of them. `kind`:
 * which one this exchange gets from everyone else. Text if nobody knows, as nearly everywhere (25 of 26, 2026-12-24).
 */
export function memoFrom(typed: string, kind?: 'id' | 'text'): Memo | undefined | 'bad-memo' {
  const plain = plainDigits(typed.trim())
  // A number is the same number on any keyboard. Words stay as they are.
  const value = /^\d+$/.test(plain) ? plain : typed.trim()
  if (!value) return undefined
  const digits = /^\d{1,20}$/.test(value) && BigInt(value) <= LARGEST
  if (digits && kind === 'id') return { kind: 'id', value: BigInt(value).toString() }
  if (/^[0-9a-f]{64}$/i.test(value)) return { kind: 'hash', value: value.toLowerCase() }
  return new TextEncoder().encode(value).length <= MEMO_BYTES ? { kind: 'text', value } : 'bad-memo'
}
