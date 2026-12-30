/**
 * Long or short, in sums only: what a trade is worth at a price, where it ends, and what may be asked of it. No network
 * and no screen. Whoever runs the market, it's one shape: some dollars that stay as they are, and some of the coin.
 */
import { type NetworkId, NOETHER, POCKETS, TRADE, type TradeCoin } from '../config/index.ts'
import type { Trade } from '../flow/action.ts'

export type By = Trade['by']

/** Whole units: dollars, coins and prices all have seven places here. */
export const ONE = 10_000_000n

/** A trade as its market has it. */
export interface Open {
  by: By
  on: TradeCoin
  /** Its number at the market. */
  id: string
  /** Each change makes a new one, so an old approval can't undo it. Only our own contract counts them. */
  version: number
  long: boolean
  times: number
  /** Dollars put in, and dollars that came back so far by closing a part. */
  put: bigint
  back: bigint
  /** What it was about when it was opened, in dollars, and the coin's price then. */
  size: bigint
  from: bigint
  /** What it's worth now is this many dollars, and this many of the coin. A short owes them, so they're below zero. */
  fixed: bigint
  coins: bigint
  /** The price that ends it. Nothing: none does. */
  ends?: bigint
  /** Where it closes by itself. `order`: what the market calls it, to take it off again. */
  stop?: { at: bigint; order?: string; follow?: number }
  profit?: { at: bigint; order?: string }
  /** The stop went off, and the exchange hasn't bought everything yet. */
  going?: true
  /** When it was opened, in seconds. Our own contract doesn't keep that. */
  since?: number
}

export const isTradeCoin = (on: string): on is TradeCoin => Object.hasOwn(TRADE.coins, on)
/** What the lists call it. Lumens have a longer name there. */
export const thingIdOf = (on: TradeCoin) => (on === 'XLM' ? 'native' : on)
export const tradeCoinOf = (thing: string): TradeCoin | undefined => {
  const on = thing === 'native' ? 'XLM' : thing
  return isTradeCoin(on) ? on : undefined
}

/** Who can run a trade on this coin here, and up to how many times. The one that takes the most first. */
export function marketsFor(network: NetworkId, on: TradeCoin): { by: By; most: number }[] {
  return [
    ...(NOETHER[network] ? [{ by: 'noether', most: TRADE.most } as const] : []),
    ...(POCKETS[network] && on === 'XLM' ? [{ by: 'blend', most: 2 } as const] : []),
  ]
}

export const worthAt = (o: Pick<Open, 'fixed' | 'coins'>, price: bigint): bigint => {
  const worth = o.fixed + (o.coins * price) / ONE
  return worth > 0n ? worth : 0n
}
/** What they won or lost if it closed at this price. */
export const wonAt = (o: Open, price: bigint) => worthAt(o, price) + o.back - o.put
/** The price at which they'd have won just this much. Below zero is lost. */
export function priceFor(o: Open, won: bigint): bigint {
  const price = ((o.put - o.back + won - o.fixed) * ONE) / o.coins
  return price > 0n ? price : 0n
}

/** How far the price can still go before it ends, as a part of the way it had at the start. Nothing when none ends it. */
export function wayLeft(o: Open, price: bigint): number | undefined {
  if (!o.ends) return undefined
  const all = Number(o.from - o.ends)
  return all === 0 ? 0 : Math.max(0, Number(price - o.ends) / all)
}
/** How far away the end is from this price, as a part of it. */
export const awayFrom = (end: bigint, price: bigint) => Math.abs(Number(end - price)) / Number(price)
/** In the last quarter of the way, and no stop that would close it before. */
export function isNearEnd(o: Open, price: bigint): boolean {
  const left = wayLeft(o, price)
  return left !== undefined && left <= TRADE.near && !o.stop
}

/** What Noether keeps for opening: a twentieth of a percent of what it's about. */
export const OPENS = 5n
export const costsToOpen = (by: By, size: bigint) => (by === 'noether' ? (size * OPENS) / 10_000n : 0n)
/** Noether ends a trade when this part of its size is left. */
const LEFT = 200n

/**
 * A trade that isn't there yet, as it would be the moment it opens. `counts`: the part of its worth Blend counts of what
 * stands behind a loan, and of what's owed, multiplied.
 */
export function wouldOpen(
  p: { by: By; on: TradeCoin; long: boolean; times: number; put: bigint },
  price: bigint,
  counts = 0.95 * 0.95,
): Open {
  const { by, on, long, times, put } = p
  const size = put * BigInt(times)
  const coins = price > 0n ? (size * ONE) / price : 0n
  const kept = put - costsToOpen(by, size)
  const o: Open = {
    ...{ by, on, id: '', version: 0, long, times, put, back: 0n, size, from: price },
    fixed: long ? kept - size : kept + size,
    coins: long ? coins : -coins,
  }
  const ends = by === 'noether' ? endsAtNoether(o) : endsAtBlend(o, counts)
  return ends ? { ...o, ends } : o
}

/** Where what's left is so little that Noether closes it. */
export function endsAtNoether(o: Pick<Open, 'fixed' | 'coins' | 'size'>): bigint | undefined {
  if (o.coins === 0n) return undefined
  const price = (((o.size * LEFT) / 10_000n - o.fixed) * ONE) / o.coins
  return price > 0n ? price : undefined
}
/** Where what's owed is more than what stands behind it counts for. A long without a loan has no such place. */
export function endsAtBlend(o: Pick<Open, 'fixed' | 'coins' | 'long'>, counts: number): bigint | undefined {
  if (o.long && o.fixed >= 0n) return undefined
  const owed = Number(o.long ? -o.fixed : -o.coins)
  const behind = Number(o.long ? o.coins : o.fixed)
  if (!(owed > 0 && behind > 0)) return undefined
  return BigInt(Math.round((o.long ? owed / (behind * counts) : (behind * counts) / owed) * 1e7))
}

/** The same trade with this much more behind it. */
export function withMore(o: Open, more: bigint, counts = 0.95 * 0.95): Open {
  const now = { ...o, put: o.put + more, fixed: o.fixed + more }
  const { ends: _, ...plain } = now
  const ends = o.by === 'noether' ? endsAtNoether(now) : endsAtBlend(now, counts)
  return ends ? { ...plain, ends } : plain
}

/** The worst price an approval still takes. */
export function worstOf(price: bigint, buys: boolean): bigint {
  const moves = (price * BigInt(TRADE.moves)) / 10_000n
  return buys ? price + moves : price - moves
}

/** Everything Noether has to be told so that it closes just this part, in hundredths. */
export const partOf = (all: bigint, part: number) => (part >= 100 ? all : (all * BigInt(part)) / 100n)
/** At least this has to stay in at Noether, so a small trade can only be closed whole. */
export const mayClosePart = (o: Open, part: number) =>
  part >= 100 || o.by !== 'noether' || o.put - partOf(o.put, part) >= TRADE.least + costsToOpen(o.by, o.size)

export type Stops =
  | 'too-little'
  | 'too-big'
  /** One the other way is open on this coin, or at Blend any at all. */
  | 'open-already'
/** Why it can't be opened, or nothing. */
export function openStops(
  p: { by: By; on: TradeCoin; long: boolean; times: number; put: bigint },
  mine: readonly Open[],
): Stops | undefined {
  const there = mine.some((o) => o.by === p.by && (p.by === 'blend' || (o.on === p.on && o.long !== p.long)))
  if (there) return 'open-already'
  if (p.put < leastFor(p)) return 'too-little'
  return p.put * BigInt(p.times) > TRADE.biggest ? 'too-big' : undefined
}
export const leastFor = (p: { by: By; long: boolean; times: number }) =>
  p.by === 'blend' && p.long && p.times > 1 ? TRADE.leastTwice : TRADE.least

export type StopWrong =
  /** The price is already past it, so it would close at once. */
  | 'past'
  /** On the wrong side of where they came in. */
  | 'side'
  /** So near the end that it might not finish before it. */
  | 'end'
/** Whether a trade can have this stop, or this profit, with the price where it is. */
export function stopWrong(
  o: Open,
  kind: 'stop' | 'profit',
  at: bigint,
  price: bigint,
): StopWrong | undefined {
  const under = kind === 'stop' ? o.long : !o.long
  if (under ? at >= price : at <= price) return 'past'
  if (o.by === 'noether' && (under ? at >= o.from : at <= o.from)) return 'side'
  if (kind === 'profit' || !o.ends) return undefined
  // Our own contract wants 2.5%. Noether looks at a price that runs a minute or two behind.
  const room = (o.ends * (o.by === 'blend' ? 26n : 10n)) / 1_000n
  return (o.long ? at < o.ends + room : at > o.ends - room) ? 'end' : undefined
}
/** The furthest stop it can have. Nothing: any will do. */
export function furthestStop(o: Open): bigint | undefined {
  if (!o.ends) return undefined
  const room = (o.ends * (o.by === 'blend' ? 27n : 11n)) / 1_000n
  return o.long ? o.ends + room : o.ends - room
}
