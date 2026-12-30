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

/** `BTC-5-1798624800`, for an address and for a room of the live line. */
/** Digits behind the point of a price in a round, where cents can decide. */
export const placesAt = (price: number) =>
  price >= 10_000 ? 0 : price >= 1_000 ? 2 : price >= 10 ? 3 : price >= 1 ? 4 : 5
/** The same for how far it went. A small way of a large price gets its cents back. */
export const placesOfWay = (by: number, price: number) => placesAt(price) || (by >= 2 ? 0 : 2)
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
/** The one that runs at that moment. */
export const liveRound = (coin: RoundCoin, minutes: number, now: number): Round => ({
  ...{ coin, minutes },
  start: Math.floor(now / (minutes * 60)) * minutes * 60,
})
export const roundAfter = (r: Round): Round => ({ ...r, start: endsAt(r) })
export const roundBefore = (r: Round): Round => ({ ...r, start: r.start - r.minutes * 60 })

/** `asks`: the time is up, and Stellar doesn't have the price yet. */
export type Phase = 'bet' | 'made' | 'runs' | 'asks'
export const phaseOf = (r: Round, now: number): Phase =>
  now < closesAt(r) ? 'bet' : now < r.start ? 'made' : now < endsAt(r) ? 'runs' : 'asks'
/** When the next thing happens, for the ring. */
export const turnsAt = (r: Round, now: number) =>
  ({ bet: closesAt(r), made: r.start, runs: endsAt(r), asks: endsAt(r) })[phaseOf(r, now)]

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
/** What somebody has in a round is worth, however it went. */
export const paidFor = (pot: Sides, stake: Sides, went: Went): bigint =>
  went === 'back' || isAlone(pot) ? stake.up + stake.down : gets(pot, stake[went], went)

/** What that much more on a side would bring with it, as things stand. It changes until betting closes. */
export function wouldGet(pot: Sides, more: bigint, side: Side, stake: Sides = { up: 0n, down: 0n }): bigint {
  const then = { ...pot, [side]: pot[side] + more }
  return isAlone(then) ? stake.up + stake.down + more : gets(then, stake[side] + more, side)
}
/** So many times their money, for one dollar more on that side. Nothing when nobody is on the other one. */
export function timesFor(pot: Sides, side: Side): number | undefined {
  const then = { ...pot, [side]: pot[side] + ROUND.dollar }
  return isAlone(then) ? undefined : Number(wouldGet(pot, ROUND.dollar, side)) / Number(ROUND.dollar)
}

export interface Point {
  /** In seconds. */
  at: number
  usd: number
}

/** The usual move of a price between now and the average that decides, in dollars. */
export function swing(coin: RoundCoin, usd: number, left: number): number {
  const [minutes, made] = [Math.max(left, 0) / 60, ROUND.step / 60]
  const spread =
    minutes > made ? Math.sqrt(minutes - made + made / 3) : minutes ** 1.5 / (made * Math.sqrt(3))
  return usd * ROUND.coins[coin].moves * spread
}

/**
 * What the price that decides would be if nothing moved any more: the average since five minutes before the end, and
 * the rest of the time at today's price. `line` is in order of time.
 */
export function wouldEnd(line: readonly Point[], end: number, now: number): number | undefined {
  const last = line.at(-1)
  if (!last) return undefined
  const from = end - ROUND.step
  if (now <= from) return last.usd
  const until = Math.min(now, end)
  let sum = last.usd * (end - until)
  let covered = end - until
  for (let i = line.length - 1; i >= 0; i--) {
    const point = line[i] as Point
    const next = line[i + 1]?.at ?? until
    const long = Math.min(next, until) - Math.max(point.at, from)
    if (long > 0) {
      sum += point.usd * long
      covered += long
    }
    if (point.at <= from) break
  }
  return covered ? sum / covered : last.usd
}

export type Ahead = { side: Side; by: number } | 'close'
/**
 * Who is ahead, from the average so far and never from the price alone: with a minute left the average names the right
 * side in 98 of 100 rounds, and the price in 88. A lead smaller than one usual swing is too close to call.
 */
export function aheadIn(r: Round, beat: number, line: readonly Point[], now: number): Ahead | undefined {
  const end = endsAt(r)
  const would = wouldEnd(line, end, now)
  if (would === undefined) return undefined
  const by = would - beat
  if (by === 0 || Math.abs(by) < swing(r.coin, beat, end - now)) return 'close'
  return { side: by > 0 ? 'up' : 'down', by: Math.abs(by) }
}
