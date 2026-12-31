/** Lending and borrowing, worked out without asking anyone. The sums are the pool's own, so they match it to the unit. */
import { EARN } from '../config/index.ts'
import { type Earn, moved } from '../flow/action.ts'
import type { Vault } from './vaults.ts'

export const down = (a: bigint, b: bigint, by: bigint) => (a * b) / by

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
  /** Everything everybody lent, with what's lent out of it. */
  all: bigint
}

/** Someone's own money in the pool. */
export interface Mine {
  /** What they lent, with what it earned, by coin. It never stands behind their own loan. */
  lent: Record<string, bigint>
  /** What they put down for a loan, and what they owe. */
  down: Record<string, bigint>
  owed: Record<string, bigint>
  /** The pool is selling what stands behind their loan, since that block. */
  sold?: number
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
  /** Other people's vaults on this network, and what they have in those. Only where somebody looks at all of it. */
  vaults?: Vault[]
}

/** What stands behind a loan. */
const XLM = 'native'

const some = (all: Record<string, bigint> | undefined) => Object.values(all ?? {}).some((x) => x > 0n)
export const hasLent = (p?: PoolNow) => some(p?.mine?.lent) || !!p?.vaults?.some((v) => v.shares > 0n)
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
export const isClose = (l: Loan, s: Sides) => covers(l, s) < EARN.warns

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

/**
 * The pool's own numbers for every reward there is. It keeps what somebody earned after they took everything out, so
 * what they have there now says nothing about it.
 */
export const rewardIds = (p: PoolNow): number[] => p.coins.flatMap(({ index }) => [index * 2, index * 2 + 1])

/** The same for a vault. Its shares are only known for sure once it's read again. */
function inVault(v: Vault, w: Earn, got?: string): Vault {
  const units = moved(w, got)
  if (w.does === 'lend') {
    const kept = BigInt(Math.floor(Number(units) * (1 - (v.keeps ?? 0)) ** 2))
    return { ...v, all: v.all + units, mine: v.mine + kept, shares: v.shares + BigInt(w.shares ?? units) }
  }
  const left = w.all || units >= v.mine ? 0n : v.mine - units
  return { ...v, all: v.all - units, mine: left, shares: v.mine ? (v.shares * left) / v.mine : 0n }
}

/**
 * What they have there once this is done. Shown until the pool itself is read again, so money is never missing in
 * between. An answer that already knows of it stays as it is.
 */
export function after(p: PoolNow, w: Earn, block: number, got?: string): PoolNow {
  const { mine } = p
  if (!mine || p.block >= block || w.does === 'collect') return p
  if (w.vault)
    return !p.vaults
      ? p
      : { ...p, block, vaults: p.vaults.map((v) => (v.id === w.vault ? inVault(v, w, got) : v)) }
  const add = (of: Record<string, bigint>, coin: string, units: bigint) => {
    const now = (of[coin] ?? 0n) + units
    return { ...of, [coin]: now > 0n ? now : 0n }
  }
  const [coin, units] = [w.coin.id, moved(w, got)]
  const all = (of: Record<string, bigint>) => (w.all ? -(of[coin] ?? 0n) : -units)
  const { sold, ...still } = mine
  const now: Mine = { ...still, ...(sold && !w.frees && { sold }) }
  if (w.does === 'lend') now.lent = add(mine.lent, coin, units)
  if (w.does === 'take-out') now.lent = add(mine.lent, coin, all(mine.lent))
  if (w.does === 'put-down') now.down = add(mine.down, coin, units)
  if (w.does === 'take-back') now.down = add(mine.down, coin, all(mine.down))
  if (w.does === 'borrow') now.owed = add(mine.owed, coin, units)
  if (w.does === 'pay-back') now.owed = add(mine.owed, coin, all(mine.owed))
  if (w.home) now.down = { ...now.down, [w.home.coin.id]: 0n }
  if (w.down) now.down = add(now.down, w.down.coin.id, BigInt(w.down.amount))
  return { ...p, block, mine: now }
}
