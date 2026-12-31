/** Up or Down, worked out without asking anyone: its clock, what a bet brings, and who is ahead. */
import { ROUND, type RoundCoin } from '../config/index.ts'

/** One round. `start` and every other time here is in seconds, the way Stellar counts. */
export interface Round {
  coin: RoundCoin
  minutes: number
  start: number
}
export type Side = 'up' | 'down'
/** What's on each side, in the smallest units of the dollar. */
export type Sides = Record<Side, bigint>
/** How it ended. `back`: everybody got back what they put in. */
export type Went = Side | 'back'

export const other = (side: Side): Side => (side === 'up' ? 'down' : 'up')

const isCoin = (coin: string): coin is RoundCoin => Object.hasOwn(ROUND.coins, coin)
/** A round somebody shares: its name comes after this. */
export const ROUND_LINK = '/r/'
export const roundName = ({ coin, minutes, start }: Round) => `${coin}-${minutes}-${start}`
/** Nothing for a round that could never be. */
export function roundIn(name: string): Round | undefined {
  const [coin = '', minutes, start, ...more] = name.split('-')
  const round = { coin: coin as RoundCoin, minutes: Number(minutes), start: Number(start) }
  return !more.length && isCoin(coin) && isRound(round) && roundName(round) === name ? round : undefined
}
export const isRound = ({ coin, minutes, start }: Round) =>
  isCoin(coin) &&
  ROUND.minutes.includes(minutes) &&
  Number.isSafeInteger(start) &&
  start > 86_400 &&
  start % (minutes * 60) === 0

/** When betting closes, and when it's over. Between closing and starting the price to beat is made. */
export const closesAt = (r: Round) => r.start - ROUND.step
export const endsAt = (r: Round) => r.start + r.minutes * 60

/** The one that takes bets at that moment. There's always exactly one of each length. */
export function nextRound(coin: RoundCoin, minutes: number, now: number): Round {
  const length = minutes * 60
  return { coin, minutes, start: (Math.floor((now + ROUND.step) / length) + 1) * length }
}

/** `asks`: the time is up, and Stellar doesn't have the price yet. */
export type Phase = 'bet' | 'made' | 'runs' | 'asks'

/**
 * What a bet gets when that side wins. The contract's own sum, to the unit: theirs comes back, and they share what the
 * others put in, less what's kept of it. `contracts/tests/rounds.json` holds both to the same cases.
 */
export function gets(pot: Sides, mine: bigint, side: Side): bigint {
  const [right, wrong] = [pot[side], pot[other(side)]]
  if (!right) return 0n
  return mine + ((wrong - (wrong * ROUND.ours) / 100n) * mine) / right
}
/** With nobody on the other side there's nothing to win, and everybody gets theirs back. */
export const isAlone = (pot: Sides) => !pot.up || !pot.down

export interface Point {
  /** In seconds. */
  at: number
  usd: number
}

export type Ahead = { side: Side; by: number } | 'close'
