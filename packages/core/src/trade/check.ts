/**
 * Long or short, in sums only: what a trade is worth at a price, where it ends, and what may be asked of it. No network
 * and no screen. Whoever runs the market, it's one shape: some dollars that stay as they are, and some of the coin.
 */
import {
  type NetworkId,
  NOETHER,
  ORDER,
  POCKETS,
  TRADE,
  type TradeCoin,
  USDC,
  ZENEX,
} from '../config/index.ts'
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

/** The dollars a market works in. */
export const dollarIn = (network: NetworkId, by: By): string =>
  ({ noether: NOETHER, zenex: ZENEX, blend: POCKETS })[by][network]?.coin ?? USDC[network]
/**
 * The dollars that have to be there for it. Zenex wants a cent for each order on top of what goes in, and one that's
 * taken off pays for the next.
 */
export function dollarsFor(
  w: Pick<Trade, 'by' | 'does' | 'puts' | 'way' | 'stop' | 'profit' | 'off'>,
): bigint {
  const puts = BigInt(w.puts ?? 0)
  if (w.by !== 'zenex') return puts
  if (w.does === 'undo') return 0n
  if (w.does !== 'set') return puts + ORDER.costs + (w.way ? ORDER.spare : 0n)
  const more = [w.stop, w.profit].filter((at) => BigInt(at ?? 0) > 0n).length - (w.off?.length ?? 0)
  return more > 0 ? BigInt(more) * ORDER.costs : 0n
}

export const worthAt = (o: Pick<Open, 'fixed' | 'coins'>, price: bigint): bigint => {
  const worth = o.fixed + (o.coins * price) / ONE
  return worth > 0n ? worth : 0n
}
/** What they won or lost if it closed at this price. */
export const wonAt = (o: Open, price: bigint) => worthAt(o, price) + o.back - o.put

export type Stops =
  | 'too-little'
  | 'too-big'
  /** One the other way is open on this coin, or at Blend any at all. */
  | 'open-already'

export type StopWrong =
  /** The price is already past it, so it would close at once. */
  | 'past'
  /** On the wrong side of where they came in. */
  | 'side'
  /** So near the end that it might not finish before it. */
  | 'end'
