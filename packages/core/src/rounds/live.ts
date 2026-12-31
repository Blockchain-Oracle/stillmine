/** What our server says about rounds while a page is open. It decides nothing: the bets and the result are Stellar's. */
import { NETWORKS, type NetworkId, ROUND, type RoundCoin } from '../config/index.ts'
import { type Point, type Round, roundIn, roundName, type Went } from './check.ts'

/** One round as it stands. Amounts in smallest units of the dollar, as text. */
export interface RoundNow {
  name: string
  up: string
  down: string
  /** People who bet, without us. */
  many: number
  /** The first few of them, by their own addresses, the largest bet first. */
  faces: string[]
  /** What we put on each side. */
  ours?: string
  /** The public price it began with, once Stellar has it, and the one it ended with. */
  from?: number
  to?: number
  went?: Went
}

export type RoomMessage =
  /** The last quarter of an hour, when somebody comes in. `now`: our clock, for a device whose own is wrong. */
  | { type: 'line'; coin: RoundCoin; points: [at: number, usd: number][]; off: number; now: number }
  | { type: 'price'; coin: RoundCoin; at: number; usd: number; off: number }
  | { type: 'round'; network: NetworkId; round: RoundNow; now: number }

/** A room of the live line. */
export type Room = `price:${RoundCoin}` | `round:${NetworkId}:${string}`
export const priceRoom = (coin: RoundCoin): Room => `price:${coin}`
export const roundRoom = (network: NetworkId, r: Round): Room => `round:${network}:${roundName(r)}`

/** Nothing for a room that could never be. */
export function roomIn(
  said: unknown,
): { room: Room; coin: RoundCoin; round?: Round; network?: NetworkId } | undefined {
  if (typeof said !== 'string') return undefined
  const [kind, first = '', name = '', ...more] = said.split(':')
  if (more.length) return undefined
  if (kind === 'price' && !name && Object.hasOwn(ROUND.coins, first))
    return { room: said as Room, coin: first as RoundCoin }
  const round = roundIn(name)
  if (kind !== 'round' || !round || !Object.hasOwn(NETWORKS, first)) return undefined
  return { room: said as Room, coin: round.coin, round, network: first as NetworkId }
}

/** Seconds of the line that are kept. */
export const KEEPS = 15 * 60

/** What a coin cost over that time, each price until the next one. Nothing without one from its first moments. */
export function averageOf(line: readonly Point[], from: number, to: number): number | undefined {
  let sum = 0
  let start: number | undefined
  for (const [i, p] of line.entries()) {
    const [begins, ends] = [Math.max(p.at, from), Math.min(line[i + 1]?.at ?? to, to)]
    if (ends <= begins) continue
    start ??= begins
    sum += p.usd * (ends - begins)
  }
  return start !== undefined && start - from < 30 && to > start ? sum / (to - start) : undefined
}

/** What there is to bet on, for the pages that only show it. `coins`: what each costs. `now`: our clock. */
export interface RoundsNow {
  now: number
  coins: Partial<Record<RoundCoin, number>>
  next: RoundNow[]
}
/** Everybody in a round, the largest first. `many`: people, without us. */
export interface InRound {
  many: number
  people: { address: string; up: string; down: string; ours?: true }[]
}
/** When it started, and the public prices it began and ended with. */
export type EarlierRound = [start: number, from: number, to: number]

/** Rounds one page hears about. Somebody who plays a lot has a slip for each of theirs beside the graph. */
const MOST = 64
/** What a page may ask for, on its side and on our server's: its prices, and the rounds it came to last. */
export function roomsFor(said: unknown): Room[] {
  const all = (Array.isArray(said) ? said : []).flatMap((r) => roomIn(r) ?? [])
  const rounds = all.filter((it) => it.round).slice(-MOST)
  return [...new Set([...all.filter((it) => !it.round), ...rounds].map((it) => it.room))]
}
