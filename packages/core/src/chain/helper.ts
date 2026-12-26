/**
 * The one-time address that pays an exchange. Only addresses, amounts and signatures go between the device and our
 * server. Each writes the papers itself from those, so what gets sent is always exactly what's described here.
 */
import {
  Account,
  Keypair,
  Operation,
  Memo as StellarMemo,
  StrKey,
  type Transaction,
  TransactionBuilder,
  xdr,
} from '@stellar/stellar-sdk'
import { accountOf } from '../address.ts'
import { BLOCKS, HELPER, RESERVE } from '../config/index.ts'
import { type Event, keeps, type Memo, type Onward, type Send, type Way } from '../flow/action.ts'
import { fromUnits } from '../money.ts'
import { asset, coinContract } from './coin.ts'
import { type ActionNumber, guardCalls, payment, type Tree } from './guard.ts'
import { Refused, send } from './send.ts'
import type { Stellar } from './stellar.ts'
import { address } from './value.ts'

/**
 * What a paper does. The first two pay or give back, then close the address. A coin's line can't be closed while
 * anything is on it, and anyone can put a speck there, so for a coin the other two only move the money.
 */
export type Does = Way | 'pay' | 'give'

/** What it's for, and whose it is. */
export type Errand = Pick<Onward, 'helper' | 'coin' | 'amount' | 'to' | 'memo'> & { owner: string }

/** The coin's own call that makes room for it. The address agrees to it with its own key. */
export const makesRoom = (coin: string, who: string): Tree => ({
  contract: coin,
  function: 'trust',
  args: [address(who)],
  inside: [],
})

/** One call: opens the address, makes room for the coin, and hands it the money. */
export function fills(
  p: { guard: string; owner: string; helper: string; what: Pick<Send, 'coin' | 'amount' | 'link'> },
  number: ActionNumber,
  passphrase: string,
): { tree: Tree; room?: Tree } {
  const { guard, owner, helper } = p
  const { id } = p.what.coin
  const [xlm, coin] = [coinContract('native', passphrase), coinContract(id, passphrase)]
  const room = id === 'native' ? undefined : makesRoom(coin, helper)
  const to = { guard, owner, to: helper }
  const tree = guardCalls(guard).run(
    number,
    [],
    [
      payment({ coin: xlm, ...to, amount: keeps(id, p.what.link) }),
      ...(room ? [room] : []),
      payment({ coin, ...to, amount: BigInt(p.what.amount) }),
    ],
  )
  return { tree, ...(room && { room }) }
}

const memoOf = ({ kind, value }: Memo) =>
  kind === 'id' ? StellarMemo.id(value) : kind === 'text' ? StellarMemo.text(value) : StellarMemo.hash(value)

/** An address starts at the number of the block it was opened in, so its papers have to fit whichever block that is. */
export const startOf = (n: number) => (BigInt(n) << 32n) + 1n

/** The last block the exchange may be paid in. After it the money can only come home, so nothing pays days later. */
export const lastFinish = (from: number) => from + HELPER.lasts

/**
 * The paper for one block. It works in any later one too, until the address has used a higher number. Not in that block
 * itself: Stellar doesn't close an address whose number is ahead of it.
 */
export function paper(e: Errand & { from: number }, does: Does, n: number, passphrase: string): Transaction {
  const pays = does === 'finish' || does === 'pay'
  const t = new TransactionBuilder(new Account(e.helper, (startOf(n) - 1n).toString()), {
    fee: String(HELPER.fee),
    networkPassphrase: passphrase,
    timebounds: { minTime: 0, maxTime: 0 },
  })
    .setMinAccountSequence('0')
    // Too early, it's turned away and not used up.
    .setLedgerbounds(n + 1, pays ? lastFinish(e.from) : 0)
  const native = e.coin === 'native'
  const money = { asset: asset(e.coin), amount: fromUnits(BigInt(e.amount)) }
  if (pays) {
    t.addOperation(Operation.payment({ destination: e.to, ...money }))
    if (e.memo) t.addMemo(memoOf(e.memo))
  } else if (!native) t.addOperation(Operation.payment({ destination: e.owner, ...money }))
  if (does === 'pay' || does === 'give') return t.build()
  if (!native) t.addOperation(Operation.changeTrust({ asset: asset(e.coin), limit: '0' }))
  return t.addOperation(Operation.accountMerge({ destination: e.owner })).build()
}

export const inBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))

const PAPERS_AHEAD = BLOCKS.approval + 1 + HELPER.spare
/** The ones that don't close are rarely needed, so there's one for every third block. */
const STEP: Record<Does, number> = { finish: 1, back: 1, pay: 3, give: 3 }
export const KINDS_OF_PAPER = (coin: string): readonly Does[] =>
  coin === 'native' ? ['finish', 'back'] : ['finish', 'back', 'pay', 'give']
/** The blocks this kind has a paper for. */
export const papersFor = (does: Does, from: number) =>
  Array.from({ length: Math.ceil(PAPERS_AHEAD / STEP[does]) }, (_, i) => from + i * STEP[does])

/** Every paper for it, signed. About as long as a blink. */
export function signPapers(
  e: Errand,
  key: Keypair,
  from: number,
  passphrase: string,
): Pick<Onward, 'from' | 'papers'> {
  const all = (does: Does) =>
    papersFor(does, from).map((n) => inBase64(key.sign(paper({ ...e, from }, does, n, passphrase).hash())))
  return { from, papers: Object.fromEntries(KINDS_OF_PAPER(e.coin).map((d) => [d, all(d)])) }
}

/** With its signature on it. Throws if that's not from this address. */
export function signedPaper(
  o: Onward,
  owner: string,
  does: Does,
  n: number,
  passphrase: string,
): Transaction {
  const t = paper({ ...o, owner }, does, n, passphrase)
  t.addSignature(o.helper, o.papers[does]?.[(n - o.from) / STEP[does]] ?? '')
  return t
}

/** Whether an ordinary payment of this coin would arrive. Asked last thing before the money leaves. */
export async function canTake(stellar: Stellar, coin: string, to: string): Promise<boolean> {
  const who = accountOf(to)
  const accountId = Keypair.fromPublicKey(who).xdrAccountId()
  const account = xdr.LedgerKey.account(new xdr.LedgerKeyAccount({ accountId }))
  const of = asset(coin)
  const own = !of.isNative() && of.getIssuer() === who
  const line =
    of.isNative() || own
      ? []
      : [xdr.LedgerKey.trustline(new xdr.LedgerKeyTrustLine({ accountId, asset: of.toTrustLineXdrObject() }))]
  const { entries } = await stellar.ask((s) => s.getLedgerEntries(account, ...line))
  const trusts = entries.some(({ val }) => val.type === 'trustline' && (val.value.flags & 1) === 1)
  return entries.some(({ val }) => val.type === 'account') && (!line.length || trusts)
}

export interface HelperNow {
  open: boolean
  /** Of the coin it's for, in smallest units. Always nothing for XLM, which closing takes home whole. */
  holds: bigint
  /** XLM that could leave with the address staying open. */
  spare: bigint
  /** The number of its last transaction. */
  sequence: bigint
  /** The block this was read at. */
  block: number
}

export async function helperNow(stellar: Stellar, o: Pick<Onward, 'helper' | 'coin'>): Promise<HelperNow> {
  const accountId = Keypair.fromPublicKey(o.helper).xdrAccountId()
  const keys: xdr.LedgerKey[] = [xdr.LedgerKey.account(new xdr.LedgerKeyAccount({ accountId }))]
  if (o.coin !== 'native') {
    const line = new xdr.LedgerKeyTrustLine({ accountId, asset: asset(o.coin).toTrustLineXdrObject() })
    keys.push(xdr.LedgerKey.trustline(line))
  }
  const { entries, latestLedger } = await stellar.ask((s) => s.getLedgerEntries(...keys))
  const now: HelperNow = { open: false, holds: 0n, spare: 0n, sequence: 0n, block: latestLedger }
  for (const { val } of entries) {
    if (val.type === 'account') {
      const { balance, seqNum, numSubEntries } = val.value
      Object.assign(now, { open: true, sequence: seqNum })
      now.spare = balance - RESERVE.each * BigInt(2 + numSubEntries)
    }
    if (val.type === 'trustline') now.holds = val.value.balance
  }
  return now
}

/** Which of these addresses exist, and the XLM on each. Stellar answers for two hundred at once. */
export async function stillOpen(stellar: Stellar, helpers: string[]): Promise<Map<string, bigint>> {
  const keys = helpers.map((h) =>
    xdr.LedgerKey.account(new xdr.LedgerKeyAccount({ accountId: Keypair.fromPublicKey(h).xdrAccountId() })),
  )
  const { entries } = await stellar.ask((s) => s.getLedgerEntries(...keys))
  return new Map(
    entries.flatMap(({ val }) =>
      val.type === 'account'
        ? [[StrKey.encodeEd25519PublicKey(val.value.accountId.value.toBytes()), val.value.balance] as const]
        : [],
    ),
  )
}

/** What of this coin can be paid out of a link's address right now. Its history can't say: whoever has the link has its key. */
export const inside = (coin: string, h: HelperNow) => {
  const left = !h.open ? 0n : coin === 'native' ? h.spare - BigInt(HELPER.fee * 2) : h.holds
  return left > 0n ? left : 0n
}

/** The money isn't there anymore: it's been paid out, or it never came. The public record knows which. */
export const isEmpty = (o: Pick<Onward, 'coin' | 'amount'>, h: HelperNow) =>
  !h.open || (o.coin !== 'native' && h.holds < BigInt(o.amount))

/** The next paper that can work. "wait": in a block from now. Nothing: they've all been used. */
export function nextPaper(o: Onward, h: HelperNow, way: Way): { does: Does; n: number } | 'wait' | undefined {
  const speck = o.coin !== 'native' && h.holds > BigInt(o.amount)
  const does = !speck ? way : way === 'finish' ? 'pay' : 'give'
  const n = papersFor(does, o.from).find((x) => startOf(x) > h.sequence)
  return n === undefined ? n : n <= h.block ? { does, n } : 'wait'
}

/** Why a paper was refused, in Stellar's own words from the result. Nothing: another one went first, so look again. */
export function whyStuck(way: Way, detail: string): Extract<Event, { type: 'stuck' }> | undefined {
  if (/bad_seq|no_account|no_source_account|too_early|too_late/i.test(detail)) return undefined
  // Stellar reports on every step, even those that only fail because an earlier one did. If they wouldn't take it,
  // the address couldn't be closed either, which says nothing about the address.
  const refused = /no_trust|no_destination|line_full|not_authorized/i.test(detail)
  const code = refused ? 'not-accepted' : 'other'
  // A speck got there first. The next look sees it, and sends a paper that doesn't close.
  if (!refused && /invalid_limit/i.test(detail)) return undefined
  const byHand = way === 'back' || /every paper/i.test(detail)
  return { type: 'stuck', reason: { code, detail: detail.slice(0, 600) }, ...(byHand && { byHand }) }
}

/** One try, signed and not sent yet. */
export interface Try {
  t: Transaction
  /** The last block it can land in. */
  last: number
  /** What of the coin it carries, in smallest units. */
  units: bigint
}
/** A transaction from a one-time address that only works in the next few blocks. A clock can be wrong, a block can't. */
export const shortly = (stellar: Stellar, helper: string, now: HelperNow) =>
  new TransactionBuilder(new Account(helper, now.sequence.toString()), {
    fee: String(HELPER.fee),
    networkPassphrase: stellar.network.passphrase,
  })
    .setTimeout(0)
    .setLedgerbounds(0, now.block + HELPER.tries + 1)

/** `rescuing`, sent. */
export async function rescue(...of: Parameters<typeof rescuing>) {
  const made = await rescuing(...of)
  return made && send(of[0], made.t)
}

/**
 * Signs for what's really at the address now, with its key made again from the passkey. For when the papers are lost,
 * or can't work: anyone may send it a speck of the coin, and Stellar only closes an address that has none left. So with
 * `closes` off, only the coin goes, because a speck can land between looking and closing.
 */
export async function rescuing(
  stellar: Stellar,
  e: Pick<Errand, 'helper' | 'owner' | 'coin'> & Partial<Errand>,
  key: Keypair,
  way: Way,
  closes = true,
): Promise<Try | undefined> {
  if (key.publicKey() !== e.helper) throw new Error('Another device made this one')
  const native = e.coin === 'native'
  const [now, line] = await Promise.all([
    helperNow(stellar, e),
    native ? undefined : stellar.ask((s) => s.getTrustline(e.helper, asset(e.coin))).catch(() => undefined),
  ])
  if (!now.open) return undefined
  const has = now.holds
  const t = shortly(stellar, e.helper, now)
  const pay = (to: string, units: bigint) =>
    units > 0n &&
    t.addOperation(Operation.payment({ destination: to, asset: asset(e.coin), amount: fromUnits(units) }))
  let left = has
  if (way === 'finish') {
    if (!e.to || !e.amount) throw new Error('Nobody knows who it was for')
    pay(e.to, BigInt(e.amount))
    if (e.memo) t.addMemo(memoOf(e.memo))
    left -= BigInt(e.amount)
  }
  if (line) {
    pay(e.owner, left)
    if (closes) t.addOperation(Operation.changeTrust({ asset: asset(e.coin), limit: '0' }))
  }
  if (closes) t.addOperation(Operation.accountMerge({ destination: e.owner }))
  const built = t.build()
  built.sign(key)
  return { t: built, last: now.block + HELPER.tries, units: inside(e.coin, now) }
}

/** Sends the next paper as it is. The address pays the fee from the bit it was given. */
export async function sendPaper(stellar: Stellar, o: Onward, owner: string, way: Way) {
  const now = await helperNow(stellar, o)
  if (isEmpty(o, now)) return 'closed' as const
  const next = nextPaper(o, now, way)
  if (next === 'wait') return next
  if (!next) throw new Refused('Every paper was used')
  return send(stellar, signedPaper(o, owner, next.does, next.n, stellar.network.passphrase))
}
