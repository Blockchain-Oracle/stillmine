/** What can be said while someone is still typing. No network, no waiting. */
import { isAddress } from '../address.ts'
import { RESERVE, TIME } from '../config/index.ts'
import { type Action, isRunning, type Send } from '../flow/action.ts'
import { toUnits } from '../money.ts'
import type { Row } from '../read/rows.ts'

export type SendProblem =
  | 'no-address'
  | 'bad-address'
  /** A real Stellar address of a kind we can't pay yet: a contract's, or one with a number inside. */
  | 'other-kind'
  | 'own-address'
  | 'no-amount'
  | 'bad-amount'
  | 'too-much'
  /** Enough in the wallet, but Stellar or a later change needs some of it. */
  | 'kept-back'
  /** Enough in the wallet, but a payment that's still running takes some of it. */
  | 'on-its-way'
  /** Known after a look at the receiver. */
  | 'opens-with-more'
  | 'must-open-first'
  | 'cannot-receive'
  | 'needs-memo'

export interface Holding {
  id: string
  units: bigint
  /** What can leave now. */
  free: bigint
  /** Approved and on its way out. Already left out of `free`. */
  leaving?: bigint
}

/** How much XLM can leave. `things` is what Stellar counts: coins added, keys, offers. */
export const freeXlm = (units: bigint, things: number, offered = 0n, change = true): bigint => {
  const kept = BigInt(2 + things) * RESERVE.each + offered + (change ? RESERVE.change : 0n)
  return units > kept ? units - kept : 0n
}

export function parseAmount(text: string): bigint | undefined {
  try {
    return toUnits(text.trim().replace(/^\./, '0.').replace(/\.$/, ''))
  } catch {
    return undefined
  }
}

/**
 * What's in the amount box, as digits and one point. A comma typed by hand is a point on many keyboards. In pasted
 * text the last mark is the point and the others only group thousands, so "1,234.5" and "1.234,5" are one number.
 */
export function cleanAmount(text: string, pasted = false): string {
  let t = text.replace(/[^\d.,]/g, '')
  if (pasted) {
    const [dot, comma] = [t.lastIndexOf('.'), t.lastIndexOf(',')]
    if (dot >= 0 && comma >= 0) t = t.replaceAll(dot > comma ? ',' : '.', '')
    else if (/(,.*,)|(\..*\.)/.test(t)) t = t.replace(/[.,]/g, '')
  }
  return t.replaceAll(',', '.').replace(/^(\d*\.\d*)\..*$/, '$1')
}

export function checkTyped(p: {
  to: string
  amount: string
  from: string
  coin: Holding
}): SendProblem | undefined {
  if (!p.to) return 'no-address'
  if (!isAddress(p.to)) return /^[CM][A-Z2-7]{55,}$/.test(p.to) ? 'other-kind' : 'bad-address'
  if (p.to === p.from) return 'own-address'
  if (!p.amount) return 'no-amount'
  const units = parseAmount(p.amount)
  if (units === undefined) return 'bad-amount'
  if (units === 0n) return 'no-amount'
  if (units > p.coin.units) return 'too-much'
  if (units > p.coin.free) return units <= p.coin.free + (p.coin.leaving ?? 0n) ? 'on-its-way' : 'kept-back'
  return undefined
}

export interface Receiver {
  opened: boolean
  /** Coins it accepts. */
  coins: string[]
  memo: boolean
}

/** After looking the receiver up. */
export function checkReceiver(r: Receiver, coin: string, units: bigint): SendProblem | undefined {
  if (r.memo) return 'needs-memo'
  if (coin === 'native') return !r.opened && units < RESERVE.opens ? 'opens-with-more' : undefined
  if (!r.opened) return 'must-open-first'
  return r.coins.includes(coin) ? undefined : 'cannot-receive'
}

/** When the same payment last went out, from this device or any other, if that was a moment ago or is still going. */
export function sentLately(
  what: Send,
  actions: readonly Action[],
  rows: readonly Row[],
  now: number,
): { at: number; running: boolean } | undefined {
  const units = BigInt(what.amount)
  const same = actions.filter(
    (a) =>
      a.state !== 'failed' &&
      a.what.to === what.to &&
      a.what.coin.id === what.coin.id &&
      BigInt(a.what.amount) === units,
  )
  const running = same.filter(isRunning)
  if (running.length) return { at: Math.max(...running.map((a) => a.at)), running: true }
  const times = [
    ...same.map((a) => a.at),
    ...rows
      .filter(
        (r) =>
          r.kind === 'sent' &&
          r.who === what.to &&
          r.coin?.id === what.coin.id &&
          r.amount !== undefined &&
          toUnits(r.amount) === units,
      )
      .map((r) => r.at),
  ].filter((at) => now - at < TIME.same)
  return times.length ? { at: Math.max(...times), running: false } : undefined
}
