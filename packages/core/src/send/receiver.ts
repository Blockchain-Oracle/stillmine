/** Whether money can go there, and whether it just did. Kept apart so that Home opens faster. */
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
import type { Row } from '../read/rows.ts'
import { checkAmount, type Holding, type Lately, type Receiver, type SendProblem } from './check.ts'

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
