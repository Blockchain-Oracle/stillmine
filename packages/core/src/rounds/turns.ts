/** The sums of a round that only its own pages and our server need. Kept apart so that Home opens faster. */
import { ROUND, type RoundCoin } from '../config/index.ts'
import {
  type Ahead,
  closesAt,
  endsAt,
  gets,
  isAlone,
  type Phase,
  type Point,
  type Round,
  type Side,
  type Sides,
  type Went,
} from './check.ts'

/** `BTC-5-1798624800`, for an address and for a room of the live line. */
/** Digits behind the point of a price in a round, where cents can decide. */
export const placesAt = (price: number) =>
  price >= 10_000 ? 0 : price >= 1_000 ? 2 : price >= 10 ? 3 : price >= 1 ? 4 : 5
/** The same for how far it went. A small way of a large price gets its cents back. */
export const placesOfWay = (by: number, price: number) => placesAt(price) || (by >= 2 ? 0 : 2)
/** The one that runs at that moment. */
export const liveRound = (coin: RoundCoin, minutes: number, now: number): Round => ({
  ...{ coin, minutes },
  start: Math.floor(now / (minutes * 60)) * minutes * 60,
})
export const roundAfter = (r: Round): Round => ({ ...r, start: endsAt(r) })
export const roundBefore = (r: Round): Round => ({ ...r, start: r.start - r.minutes * 60 })
export const phaseOf = (r: Round, now: number): Phase =>
  now < closesAt(r) ? 'bet' : now < r.start ? 'made' : now < endsAt(r) ? 'runs' : 'asks'
/** When the next thing happens, for the ring. */
export const turnsAt = (r: Round, now: number) =>
  ({ bet: closesAt(r), made: r.start, runs: endsAt(r), asks: endsAt(r) })[phaseOf(r, now)]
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
