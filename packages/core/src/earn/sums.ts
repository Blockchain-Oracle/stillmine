/** The sums of lending and borrowing that only their own pages and our server need. Kept apart so that Home opens faster. */
import { EARN } from '../config/index.ts'
import type { Earn, ReasonCode } from '../flow/action.ts'
import {
  badPrices,
  covers,
  down,
  type Kept,
  type Loan,
  loanOf,
  type Market,
  type PoolNow,
  type Priced,
  type Sides,
  sidesOf,
} from './check.ts'

const SEVEN = 10_000_000n
const TWELVE = 1_000_000_000_000n
const YEAR = 31_536_000n
const MOST_USED = 9_500_000n
const up = (a: bigint, b: bigint, by: bigint) => (a * b + by - 1n) / by
const parts = (a: bigint, b: bigint, of: bigint) => (b ? (a * of + b - 1n) / b : 0n)

export const lentOf = (k: Kept, shares: bigint) => down(shares, k.data.b_rate, TWELVE)
export const owedOf = (k: Kept, shares: bigint) => up(shares, k.data.d_rate, TWELVE)

/** The part of it that's lent out, and never more than all. */
function used(k: Kept) {
  const [out, all] = [owedOf(k, k.data.d_supply), lentOf(k, k.data.b_supply)]
  return out === 0n ? 0n : out >= all ? SEVEN : parts(out, all, SEVEN)
}

/** What borrowing costs in a year, before it's paid on what was added. The more is lent out, the dearer it gets. */
function costs(k: Kept): bigint {
  const { util, r_base, r_one, r_two, r_three } = k.config
  const [now, aim] = [used(k), BigInt(util)]
  const [base, one, two, three] = [r_base, r_one, r_two, r_three].map(BigInt) as [
    bigint,
    bigint,
    bigint,
    bigint,
  ]
  if (now <= aim) return up(up(parts(now, aim, SEVEN), one, SEVEN) + base, k.data.ir_mod, SEVEN)
  if (now <= MOST_USED)
    return up(up(parts(now - aim, MOST_USED - aim, SEVEN), two, SEVEN) + one + base, k.data.ir_mod, SEVEN)
  const last = up(parts(now - MOST_USED, SEVEN - MOST_USED, SEVEN), three, SEVEN)
  return last + up(k.data.ir_mod, two + one + base, SEVEN)
}

/** The parts of a whole someone gets for lending it for a year, and pays for borrowing it. `cut`: what the pool keeps. */
export function rates(k: Kept, cut: number): { lends: number; borrows: number } {
  const cost = costs(k)
  const share = down(SEVEN - BigInt(cut), used(k), SEVEN)
  return { lends: Number(down(cost, share, SEVEN)) / 1e7, borrows: Number(cost) / 1e7 }
}

/** The pool adds interest only when someone uses it. This adds what has come since. */
export function untilNow(k: Kept, cut: number, seconds: bigint): Kept {
  const since = seconds - k.data.last_time
  if (since <= 0n || used(k) === 0n) return k
  const more = TWELVE + up((since * TWELVE) / YEAR, costs(k), SEVEN)
  const d_rate = up(more, k.data.d_rate, TWELVE)
  const [out, all] = [owedOf(k, k.data.d_supply), lentOf(k, k.data.b_supply)]
  const earned = up(k.data.d_supply, d_rate, TWELVE) - out
  if (earned <= 0n || !k.data.b_supply) return { ...k, data: { ...k.data, d_rate, last_time: seconds } }
  const b_rate = ((all + earned - down(earned, BigInt(cut), SEVEN)) * TWELVE) / k.data.b_supply
  return { ...k, data: { ...k.data, b_rate, d_rate, last_time: seconds } }
}

/** The most they may owe with that much put down. We stop well before the pool would. */
export const mostOwed = (put: bigint, s: Sides, times: number = EARN.covers): bigint =>
  s.owed.usd > 0
    ? BigInt(Math.floor((Number(put) * s.down.usd * s.down.counts * s.owed.owes) / s.owed.usd / times))
    : 0n

/** The least that has to be put down to owe that much, with a little over, because a price moves while they read. */
export const leastDown = (owed: bigint, s: Sides, least = 0, times: number = EARN.covers): bigint => {
  const one = s.down.usd * s.down.counts
  if (!(one > 0) || owed <= 0n) return 0n
  const dollars = (Number(owed) * s.owed.usd * times) / s.owed.owes
  return BigInt(Math.ceil((Math.max(dollars, least * 1e7) / one) * EARN.over))
}

/** The price at which what they put down can be sold. */
export const soldAt = (l: Loan, s: Sides): number | undefined =>
  l.owed > 0n && l.down > 0n ? s.down.usd / covers(l, s) : undefined

/** Close to being sold: said on Home, with the two ways out. */
/** How much cheaper the Lumens can still get before some are sold, as a part of what they cost now. */
export const canFall = (l: Loan, s: Sides) => Math.max(0, 1 - 1 / covers(l, s))

/**
 * What ends a sale that already runs: so much paid back, or so much more behind the loan. The pool only calls it off
 * when the loan is covered again in the same step, so less than this changes nothing.
 */
export const endsSale = (l: Loan, s: Sides, least = 0) => {
  const [pays, puts] = [
    l.owed - mostOwed(l.down, s, EARN.frees),
    leastDown(l.owed, s, least, EARN.frees) - l.down,
  ]
  return { pays: pays > 0n ? pays : 0n, puts: puts > 0n ? puts : 0n }
}
/** Nobody can call a sale off while the pool stands still. */
export const canFree = (p: Pick<PoolNow, 'status'>) => p.status <= 1

/** What they put down that they may take back now. All of it once nothing is owed. */
export function freeDown(l: Loan, s: Sides, least = 0): bigint {
  if (l.owed <= 0n) return l.down
  const free = l.down - leastDown(l.owed, s, least)
  return free > 0n ? free : 0n
}

/** The loan as it would stand after this. */
export function loanAfter(w: Earn, l: Loan): Loan {
  const units = BigInt(w.amount)
  const less = (a: bigint) => (a > units && !w.all ? a - units : 0n)
  if (w.does === 'borrow') return { down: l.down + BigInt(w.down?.amount ?? 0), owed: l.owed + units }
  if (w.does === 'pay-back') return { down: w.home ? 0n : l.down, owed: less(l.owed) }
  if (w.does === 'put-down') return { ...l, down: l.down + units }
  return w.does === 'take-back' ? { ...l, down: less(l.down) } : l
}

/** These bring a loan closer to being sold. */
export const risks = (w: Pick<Earn, 'does'>, l: Loan) =>
  w.does === 'borrow' || (w.does === 'take-back' && l.owed > 0n)

/** Why we don't do this to a loan, though the pool itself would allow it. Asked right before every approval. */
export function loanStops(
  p: PoolNow,
  w: Earn,
  borrows: string,
  prices: Record<string, Priced | undefined>,
  market: Market,
  now: number,
): ReasonCode | undefined {
  const loan = loanOf(p, borrows)
  if (!risks(w, loan)) return undefined
  const sides = sidesOf(p, borrows, prices)
  if (!sides || badPrices(prices, borrows, market, now)) return 'no-price'
  return covers(loanAfter(w, loan), sides) < EARN.covers ? 'too-much' : undefined
}

/** What leaves the wallet to pay all of it back: a speck more than is owed, because it grows until Stellar has it. */
export const allOwed = (owed: bigint) => owed + BigInt(Math.ceil(Number(owed) * EARN.spare)) + 1n
