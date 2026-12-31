/** What a trade's page counts: where things stand on a line, how far away they are, and round amounts to offer. */
import { type By, ONE, type Open } from '@stillmine/core/trade/check'
import { awayFrom, priceFor, stopWrong, withMore, wouldOpen } from '@stillmine/core/trade/sums'
import { usdOf } from '../rounds/slips.ts'

/** How many times it is by now: money that was added brings it down. */
export const timesNow = (o: Pick<Open, 'size' | 'put'>) => (o.put > 0n ? Number(o.size) / Number(o.put) : 0)

/** How far from the price it opens at such a trade ends, as a part of that. Nothing: it never does. */
export function endsAway(by: By, long: boolean, times: number): number | undefined {
  const price = 1_000n * ONE
  const { ends } = wouldOpen({ by, on: 'XLM', long, times, put: 100n * ONE }, price)
  return ends ? awayFrom(ends, price) : undefined
}

/**
 * Always read from the start to the end: where it ends, where they came in, and winning beyond that. `at` says where a
 * price is on it, from 0 to 1.
 */
export function lineOf(o: Open, price: number) {
  const way = o.long ? 1 : -1
  const [from, end, profit] = [usdOf(o.from), usdOf(o.ends ?? 0n), o.profit ? usdOf(o.profit.at) : undefined]
  const all = Math.max(
    Math.abs(from - end) * 1.7,
    (price - end) * way * 1.15,
    profit === undefined ? 0 : (profit - end) * way * 1.08,
  )
  const at = (p: number) => Math.max(0, Math.min(1, ((p - end) * way) / all))
  return { from: at(from), now: at(price), at }
}

/** 1, 2, 2.5 and 5 with zeros, whole from one dollar on. */
const NICE = [1, 2, 2.5, 5]
/** The round amount nearest to a fifth of what they put in, in their own money. */
export function stepFor(put: number): number {
  const wants = Math.max(put / 5, 1e-6)
  const ten = 10 ** Math.floor(Math.log10(wants))
  const all = [...NICE, 10].map((n) => n * ten).filter((n) => ten < 1 || Number.isInteger(n))
  const off = (n: number) => Math.abs(Math.log(n / wants))
  return all.reduce((a, b) => (off(b) < off(a) ? b : a))
}
/** So many of those are offered: a profit may go far, a loss only as far as there's money. */
export const STEPS = { profit: [1, 2, 5, 10], stop: [1, 2, 3, 4] } as const
export type Goal = keyof typeof STEPS

/** Where the price is when they've made, or lost, just this many dollars. */
export const priceAt = (o: Open, goal: Goal, dollars: number) => {
  const units = BigInt(Math.round(dollars * 1e7))
  return priceFor(o, goal === 'profit' ? units : -units)
}
/** The money a pulled tag lands on, so nobody has to aim at a cent. In their own money. */
export const landsOn = (put: number) => (put >= 100 ? 1 : put >= 20 ? 0.5 : 0.1)
export const mayStand = (o: Open, goal: Goal, at: bigint, price: bigint) =>
  at > 0n && !stopWrong(o, goal, at, price)

/** How far the graph has to look back, so a price they judge is seen beside real days. As a part of today's. */
export function spanOf(o: Open, what: Goal | 'add', price: bigint, step: number): number {
  const far = (at: bigint | undefined) => (at ? awayFrom(at, price) : 0)
  if (what === 'add') return Math.min(0.19, far(withMore(o, BigInt(Math.round(step * 1e7))).ends) * 1.2)
  const first = STEPS[what].map((n) => priceAt(o, what, n * step)).find((at) => mayStand(o, what, at, price))
  return far(o[what]?.at ?? first ?? priceAt(o, what, step)) * 1.5
}
