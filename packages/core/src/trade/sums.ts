/** The sums of a long or short that only its own pages and our server need. Kept apart so that Home opens faster. */
import { type NetworkId, NOETHER, ORDER, POCKETS, TRADE, type TradeCoin, ZENEX } from '../config/index.ts'
import { type By, ONE, type Open, type Stops, type StopWrong, worthAt } from './check.ts'

/**
 * Who can run a trade on this coin here, and up to how many times. The one that takes the most first. On Testnet Zenex
 * works in dollars only its own site hands out, and Noether is open there, so nobody is sent to it.
 */
export function marketsFor(network: NetworkId, on: TradeCoin): { by: By; most: number }[] {
  return [
    ...(NOETHER[network] ? [{ by: 'noether', most: TRADE.most } as const] : []),
    ...(ZENEX[network] && network === 'mainnet' && on === 'XLM'
      ? [{ by: 'zenex', most: TRADE.most } as const]
      : []),
    ...(POCKETS[network] && on === 'XLM' ? [{ by: 'blend', most: 2 } as const] : []),
  ]
}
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
export const costsToOpen = (by: By, size: bigint) =>
  (size * (by === 'noether' ? OPENS : by === 'zenex' ? ORDER.takes : 0n)) / 10_000n
/** Closing is free but at Zenex, which takes the same again. */
export const costsToClose = (by: By, size: bigint) => (by === 'zenex' ? costsToOpen(by, size) : 0n)
/** Noether ends a trade when this part of its size is left. */
const LEFT = 200n

/**
 * A trade that isn't there yet, as it would be the moment it opens. `counts`: the part of its worth Blend counts of what
 * stands behind a loan, and of what's owed, multiplied.
 */
export function wouldOpen(
  p: { by: By; on: TradeCoin; long: boolean; times: number; put: bigint },
  price: bigint,
  counts: number = TRADE.counts,
): Open {
  const { by, on, long, times, put } = p
  const size = put * BigInt(times)
  const coins = price > 0n ? (size * ONE) / price : 0n
  const kept = put - costsToOpen(by, size) - costsToClose(by, size)
  const o: Open = {
    ...{ by, on, id: '', version: 0, long, times, put, back: 0n, size, from: price },
    fixed: long ? kept - size : kept + size,
    coins: long ? coins : -coins,
  }
  const ends = by === 'blend' ? endsAtBlend(o, counts) : endsAtPart(o, by === 'zenex' ? ORDER.ends : LEFT)
  return ends ? { ...o, ends } : o
}

/** Where what's left is so little that the market closes it. `left`: ten-thousandths of its size. */
export function endsAtPart(
  o: Pick<Open, 'fixed' | 'coins' | 'size'>,
  left: bigint = LEFT,
): bigint | undefined {
  if (o.coins === 0n) return undefined
  const price = (((o.size * left) / 10_000n - o.fixed) * ONE) / o.coins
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

/** The one of them that takes new trades right now, as far as anybody has read. */
export const openAt = <M extends { by: By }>(
  markets: readonly M[],
  on: TradeCoin,
  now: { paused?: unknown; halted: readonly TradeCoin[]; zenex?: unknown } | undefined,
): M | undefined =>
  markets.find(({ by }) =>
    by === 'noether' ? !now?.paused && !now?.halted.includes(on) : by === 'zenex' ? !now?.zenex : true,
  )
/** The part of its size this market ends it at, out of where it says that is. */
const leftAt = (o: Open) =>
  o.by === 'zenex'
    ? o.ends && o.size
      ? ((o.fixed + (o.coins * o.ends) / ONE) * 10_000n + o.size / 2n) / o.size
      : ORDER.ends
    : LEFT
/** The same trade with this much more behind it. */
export function withMore(o: Open, more: bigint, counts: number = TRADE.counts): Open {
  const now = { ...o, put: o.put + more, fixed: o.fixed + more }
  const { ends: _, ...plain } = now
  const ends = o.by === 'blend' ? endsAtBlend(now, counts) : endsAtPart(now, leftAt(o))
  return ends ? { ...plain, ends } : plain
}

/** The worst price an approval still takes. `by`: how much worse, in hundredths of a percent. */
export function worstOf(price: bigint, buys: boolean, by: number = TRADE.moves): bigint {
  const moves = (price * BigInt(by)) / 10_000n
  return buys ? price + moves : price - moves
}

/**
 * What at least has to be there afterwards, at the worst price an approval takes. Opening through Blend: what stands
 * behind the loan, Lumens for a long and dollars for a short. Closing: the dollars that come back.
 */
export const leastToOpen = (o: Open, by: number = TRADE.moves) => {
  const slips = BigInt(by)
  return o.long ? (o.coins * (10_000n - slips)) / 10_000n : o.fixed - (o.size * slips) / 10_000n
}
export const leastBack = (o: Open, price: bigint, part: number) =>
  partOf(worthAt(o, worstOf(price, !o.long)), part)

/** What holding it costs in a day, in dollars. Below zero, it pays them. `hourly`: what a long pays an hour, in tenths of a millionth. */
export const dailyOf = (o: Pick<Open, 'size' | 'long'>, hourly: bigint) =>
  ((o.size * hourly * 24n) / ONE) * (o.long ? 1n : -1n)

/** Everything Noether has to be told so that it closes just this part, in hundredths. */
export const partOf = (all: bigint, part: number) => (part >= 100 ? all : (all * BigInt(part)) / 100n)
/** At least this has to stay in at Noether, so a small trade can only be closed whole. Zenex wants a dollar of size in both. */
export const mayClosePart = (o: Open, part: number) =>
  part >= 100 ||
  o.by === 'blend' ||
  (o.by === 'zenex' && partOf(o.size, Math.min(part, 100 - part)) >= ORDER.least) ||
  (o.by === 'noether' && o.put - partOf(o.put, part) >= TRADE.least + costsToOpen(o.by, o.size))
/** Why it can't be opened, or nothing. */
export function openStops(
  p: { by: By; on: TradeCoin; long: boolean; times: number; put: bigint },
  mine: readonly Open[],
): Stops | undefined {
  const there = mine.some(
    (o) => o.by === p.by && (p.by !== 'noether' || (o.on === p.on && o.long !== p.long)),
  )
  if (there) return 'open-already'
  if (p.put < leastFor(p)) return 'too-little'
  return p.put > mostFor(p) ? 'too-big' : undefined
}
export const leastFor = (p: { by: By; long: boolean; times: number }) =>
  p.by === 'zenex' ? ORDER.least : p.by === 'blend' && p.long && p.times > 1 ? TRADE.leastTwice : TRADE.least
/** The most that goes into one. */
export function mostFor(p: { by: By; times: number }): bigint {
  if (p.by !== 'zenex') return TRADE.biggest / BigInt(p.times)
  return less(ORDER.biggest / BigInt(p.times), ORDER.most)
}
/**
 * Closing a part at Zenex pays out what it won, and from what was put in only what the order names. What it lost comes
 * off that first, so what stays open is exactly the rest of the same trade.
 */
export function freesAt(o: Open, price: bigint, part: number): bigint {
  const kept = o.fixed + (o.long ? o.size : -o.size)
  return less(partOf(kept, part), partOf(worthAt(o, price), part))
}
const less = (a: bigint, b: bigint) => (a < b ? a : b)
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
