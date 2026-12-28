/** Lending and borrowing, worked out without asking anyone. The sums are the pool's own, so they match it to the unit. */
import { EARN } from '../config/index.ts'
import { type Earn, moved, type ReasonCode } from '../flow/action.ts'

const SEVEN = 10_000_000n
const TWELVE = 1_000_000_000_000n
const YEAR = 31_536_000n
const MOST_USED = 9_500_000n

const down = (a: bigint, b: bigint, by: bigint) => (a * b) / by
const up = (a: bigint, b: bigint, by: bigint) => (a * b + by - 1n) / by
const parts = (a: bigint, b: bigint, of: bigint) => (b ? (a * of + b - 1n) / b : 0n)

/** One coin in the pool, as the pool keeps it. Parts of a whole have seven places, and `bRate` and `dRate` twelve. */
export interface Kept {
  config: {
    c_factor: number
    l_factor: number
    max_util: number
    r_base: number
    r_one: number
    r_two: number
    r_three: number
    reactivity: number
    util: number
    enabled: boolean
    supply_cap: bigint
  }
  data: {
    /** What one share of what's lent, and of what's owed, is worth. */
    b_rate: bigint
    d_rate: bigint
    b_supply: bigint
    d_supply: bigint
    ir_mod: bigint
    /** The second its interest was last added. */
    last_time: bigint
  }
}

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

/** A price in dollars and the second it's from. */
export interface Priced {
  usd: number
  at: number
}

export interface PoolCoin {
  id: string
  code: string
  /** Its number in the pool. */
  index: number
  lends: number
  borrows: number
  /** What everyone together can take out right now, and still borrow. */
  left: bigint
  room: bigint
  /** How much of its worth stands behind a loan, and how much of a loan in it counts, from 0 to 1. */
  counts: number
  owes: number
  /** Whether more of it is taken in. */
  open: boolean
}

/** Someone's own money in the pool. */
export interface Mine {
  /** What they lent, with what it earned, by coin. It never stands behind their own loan. */
  lent: Record<string, bigint>
  /** What they put down for a loan, and what they owe. */
  down: Record<string, bigint>
  owed: Record<string, bigint>
}

export interface PoolNow {
  /** The block it was read at, and the second its sums are for. */
  block: number
  at: number
  /** 0 and 1: everything works. 2 and 3: nobody can borrow. From 4: nobody can lend either. */
  status: number
  /** Dollars that have to stand behind any loan. */
  least: number
  coins: PoolCoin[]
  mine?: Mine
}

/** What stands behind a loan. */
const XLM = 'native'

const some = (all: Record<string, bigint> | undefined) => Object.values(all ?? {}).some((x) => x > 0n)
export const hasLent = (p?: PoolNow) => some(p?.mine?.lent)
export const hasLoan = (p?: PoolNow) => some(p?.mine?.owed)
export const hasPutDown = (p?: PoolNow) => some(p?.mine?.down)
/** Anything of theirs that would be left behind. */
export const hasAny = (p?: PoolNow) => hasLent(p) || hasLoan(p) || hasPutDown(p)

export const poolCoin = (p: PoolNow, id: string) => p.coins.find((c) => c.id === id)

/** A loan in one coin against another, in units of each. */
export interface Loan {
  down: bigint
  owed: bigint
}
export interface Sides {
  down: Pick<PoolCoin, 'counts'> & { usd: number }
  owed: Pick<PoolCoin, 'owes'> & { usd: number }
}
/** How often what's put down covers what's owed, as the pool counts it. At 1 it can be sold. Nothing owed: no end to it. */
export const covers = (l: Loan, s: Sides): number =>
  l.owed > 0n
    ? (Number(l.down) * s.down.usd * s.down.counts) / ((Number(l.owed) * s.owed.usd) / s.owed.owes)
    : Number.POSITIVE_INFINITY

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
export const isClose = (l: Loan, s: Sides) => covers(l, s) < EARN.warns

/** What they put down that they may take back now. All of it once nothing is owed. */
export function freeDown(l: Loan, s: Sides, least = 0): bigint {
  if (l.owed <= 0n) return l.down
  const free = l.down - leastDown(l.owed, s, least)
  return free > 0n ? free : 0n
}

/**
 * What the market pays for each coin, to hold the pool's own prices against. One that's missing couldn't be read, and
 * then nobody can say whether the pool is right. `untraded`: Testnet money, which has no market.
 */
export type Market = Record<string, number | undefined> | 'untraded'
/** Why nobody should borrow on these prices: the pool has none, it's old, or it isn't what the market says. */
export function badPrice(
  p: Priced | undefined,
  market: number | undefined | 'untraded',
  now: number,
): 'none' | 'old' | 'off' | undefined {
  if (!p || !(p.usd > 0)) return 'none'
  if (now - p.at * 1_000 > EARN.stale) return 'old'
  if (market === 'untraded') return undefined
  if (!market || !(market > 0)) return 'none'
  return Math.abs(p.usd / market - 1) > EARN.off ? 'off' : undefined
}
/** Either of the two a loan hangs on. */
export const badPrices = (
  prices: Record<string, Priced | undefined>,
  borrows: string,
  market: Market,
  now: number,
) =>
  [XLM, borrows]
    .map((coin) => badPrice(prices[coin], market === 'untraded' ? market : market[coin], now))
    .find(Boolean)

/** What they put down, and what they owe. */
export const loanOf = (p: PoolNow | undefined, borrows: string): Loan => ({
  down: p?.mine?.down[XLM] ?? 0n,
  owed: p?.mine?.owed[borrows] ?? 0n,
})
/** Both at the prices the pool goes by. Nothing while one of them isn't known. */
export function sidesOf(
  p: PoolNow | undefined,
  borrows: string,
  prices: Record<string, Priced | undefined> | undefined,
): Sides | undefined {
  const [down, owed] = [p && poolCoin(p, XLM), p && poolCoin(p, borrows)]
  const [a, b] = [prices?.[XLM], prices?.[borrows]]
  if (!down || !owed || !a || !b) return undefined
  return { down: { counts: down.counts, usd: a.usd }, owed: { owes: owed.owes, usd: b.usd } }
}

/** The loan as it would stand after this. */
export function loanAfter(w: Earn, l: Loan): Loan {
  const units = BigInt(w.amount)
  const less = (a: bigint) => (a > units && !w.all ? a - units : 0n)
  if (w.does === 'borrow') return { down: l.down + BigInt(w.down?.amount ?? 0), owed: l.owed + units }
  if (w.does === 'pay-back') return { ...l, owed: less(l.owed) }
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

/**
 * The pool's own numbers for every reward there is. It keeps what somebody earned after they took everything out, so
 * what they have there now says nothing about it.
 */
export const rewardIds = (p: PoolNow): number[] => p.coins.flatMap(({ index }) => [index * 2, index * 2 + 1])

/** What leaves the wallet to pay all of it back: a speck more than is owed, because it grows until Stellar has it. */
export const allOwed = (owed: bigint) => owed + BigInt(Math.ceil(Number(owed) * EARN.spare)) + 1n

/**
 * What they have there once this is done. Shown until the pool itself is read again, so money is never missing in
 * between. An answer that already knows of it stays as it is.
 */
export function after(p: PoolNow, w: Earn, block: number, got?: string): PoolNow {
  const { mine } = p
  if (!mine || p.block >= block || w.does === 'collect') return p
  const add = (of: Record<string, bigint>, coin: string, units: bigint) => {
    const now = (of[coin] ?? 0n) + units
    return { ...of, [coin]: now > 0n ? now : 0n }
  }
  const [coin, units] = [w.coin.id, moved(w, got)]
  const all = (of: Record<string, bigint>) => (w.all ? -(of[coin] ?? 0n) : -units)
  const now: Mine = { ...mine }
  if (w.does === 'lend') now.lent = add(mine.lent, coin, units)
  if (w.does === 'take-out') now.lent = add(mine.lent, coin, all(mine.lent))
  if (w.does === 'put-down') now.down = add(mine.down, coin, units)
  if (w.does === 'take-back') now.down = add(mine.down, coin, all(mine.down))
  if (w.does === 'borrow') now.owed = add(mine.owed, coin, units)
  if (w.does === 'pay-back') now.owed = add(mine.owed, coin, all(mine.owed))
  if (w.down) now.down = add(now.down, w.down.coin.id, BigInt(w.down.amount))
  return { ...p, block, mine: now }
}
