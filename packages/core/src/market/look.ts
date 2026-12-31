/**
 * What a price graph shows, before anything is drawn: which points make its line, which candles stand there, what's
 * written beside them, and which moment is under a finger. The website and the phone draw from the same answers.
 */
import type { Candle as Sent, Step } from './facts.ts'

const MINUTE = 60_000
export const msOf = (step: Step) => step * MINUTE

/** One candle, in milliseconds. Without volume nobody traded, and the price stands where it was. */
export interface Bar {
  at: number
  open: number
  high: number
  low: number
  close: number
  volume: number
}
export type Point = readonly [at: number, usd: number]

/** Empty stretches can be long where hardly anybody trades. */
const MOST = 900
/** A wick is at most this many times as long as nine of ten others are, and never cut under this. */
const [LONGER, SHORT] = [2, 0.004]

/** One trade that went wild must not flatten everything beside it. What it ended at stays as it was. */
function tamed(list: readonly Bar[]): Bar[] {
  const wicks = list
    .filter((c) => c.volume)
    .map((c) => (c.high - c.low) / c.close)
    .sort((a, b) => a - b)
  const most = Math.max(SHORT, (wicks[Math.floor(wicks.length * 0.9)] ?? 0) * LONGER)
  return list.map((c) => ({
    ...c,
    high: Math.min(c.high, Math.max(c.open, c.close) * (1 + most)),
    low: Math.max(c.low, Math.min(c.open, c.close) * (1 - most)),
  }))
}

/**
 * The candles as they stand at `now`, with a flat one for each step in which nobody traded. `usd`: what it costs right
 * now, which moves the last one. `calm`: few people trade it, so its wicks are cut.
 */
export function barsOf(
  sent: readonly Sent[],
  step: Step,
  { now, usd, calm }: { now: number; usd?: number | undefined; calm?: boolean | undefined },
): Bar[] {
  const long = msOf(step)
  const read = sent.map(
    ([at, open, high, low, close, volume]): Bar => ({ at: at * 1_000, open, high, low, close, volume }),
  )
  const all: Bar[] = []
  const quiet = (till: number) => {
    let last = all.at(-1)
    while (last && till - last.at >= long && all.length < MOST) {
      const { close } = last
      last = { at: last.at + long, open: close, high: close, low: close, close, volume: 0 }
      all.push(last)
    }
  }
  for (const c of calm ? tamed(read) : read) {
    quiet(c.at - 1)
    all.push(c)
  }
  quiet(now)
  const last = all.at(-1)
  if (last && usd !== undefined && now - last.at < long)
    all[all.length - 1] = {
      ...last,
      close: usd,
      high: Math.max(last.high, usd),
      low: Math.min(last.low, usd),
    }
  return all
}

/** Farther than this from both beside it, and it was one trade nobody else would have made. */
const WILD = 0.06
/** One point for each candle, in its middle, and `usd` at the end. */
export function pointsOf(bars: readonly Bar[], step: Step, usd: number | undefined): Point[] {
  const half = msOf(step) / 2
  const raw = bars.map((c): Point => [c.at + half, c.close])
  const last = raw.at(-1)
  if (last && usd !== undefined) raw[raw.length - 1] = [last[0], usd]
  return raw.map((p, i) => {
    const [a, b] = [raw[i - 1], raw[i + 1]]
    if (!a || !b) return p
    const middle = Math.max(Math.min(a[1], p[1]), Math.min(Math.max(a[1], p[1]), b[1]))
    return Math.abs(p[1] / middle - 1) > WILD ? [p[0], middle] : p
  })
}

/** Fewer points that still look the same: of each stretch the one that stands out most. The highest and lowest always stay. */
export function fewer(all: readonly Point[], most: number): Point[] {
  if (all.length <= most) return [...all]
  const keep: Point[] = [all[0] as Point]
  const size = (all.length - 2) / (most - 2)
  let a = all[0] as Point
  for (let i = 0; i < most - 2; i++) {
    const [from, to] = [Math.floor(i * size) + 1, Math.floor((i + 1) * size) + 1]
    const next = all.slice(to, Math.min(all.length, Math.floor((i + 2) * size) + 1))
    const [x, y] = [0, 1].map(
      (k) => next.reduce((s, p) => s + (p[k as 0 | 1] as number), 0) / next.length,
    ) as [number, number]
    let [best, area] = [all[from] as Point, -1]
    for (const p of all.slice(from, to)) {
      const large = Math.abs((a[0] - x) * (p[1] - a[1]) - (a[0] - p[0]) * (y - a[1]))
      if (large > area) [best, area] = [p, large]
    }
    keep.push(best)
    a = best
  }
  keep.push(all.at(-1) as Point)
  for (const pick of [Math.max, Math.min]) {
    const end = pick(...all.map((p) => p[1]))
    if (!keep.some((p) => p[1] === end)) keep.push(all.find((p) => p[1] === end) as Point)
  }
  return keep.sort((p, q) => p[0] - q[0])
}

/** One soft line through all of them that never goes past one: a price that didn't fall isn't drawn as if it did. */
export function softened(p: readonly Point[], between = 6): Point[] {
  const n = p.length
  if (n < 2) return [...p]
  const x = (i: number) => (p[i] as Point)[0]
  const y = (i: number) => (p[i] as Point)[1]
  const slope = Array.from({ length: n - 1 }, (_, i) => (y(i + 1) - y(i)) / (x(i + 1) - x(i) || 1))
  const lean = Array.from({ length: n }, (_, i) => {
    const [a, b] = [slope[i - 1], slope[i]]
    if (a === undefined || b === undefined) return a ?? b ?? 0
    return a * b <= 0 ? 0 : (3 * a * b) / (Math.max(a, b) + 2 * Math.min(a, b) || 1)
  })
  const all: Point[] = []
  for (let i = 0; i < n - 1; i++) {
    const h = x(i + 1) - x(i)
    for (let s = 0; s < between; s++) {
      const u = s / between
      const [u2, u3] = [u * u, u * u * u]
      all.push([
        x(i) + h * u,
        (2 * u3 - 3 * u2 + 1) * y(i) +
          (u3 - 2 * u2 + u) * h * (lean[i] as number) +
          (-2 * u3 + 3 * u2) * y(i + 1) +
          (u3 - u2) * h * (lean[i + 1] as number),
      ])
    }
  }
  all.push(p[n - 1] as Point)
  return all
}

/** The same heights, softer and never above them: the lowest nearby, and then the average of those. Down is more. */
export function hung(ys: readonly number[], near: number): number[] {
  const n = ys.length
  const at = (i: number) => Math.max(0, Math.min(n - 1, i))
  const low = ys.map((y, i) => {
    let most = y
    for (let j = at(i - near); j <= at(i + near); j++) most = Math.max(most, ys[j] as number)
    return most
  })
  let sum = 0
  for (let j = -near; j <= near; j++) sum += low[at(j)] as number
  return low.map((_, i) => {
    const soft = sum / (2 * near + 1)
    sum += (low[at(i + near + 1)] as number) - (low[at(i - near)] as number)
    return soft
  })
}

/** Round prices between two others, about one for every `apart` pixels of `tall`. */
export function pricesBetween(
  low: number,
  high: number,
  tall: number,
  apart = 52,
): { list: number[]; step: number } {
  const many = Math.max(3, Math.min(8, Math.round(tall / apart)))
  const rough = (high - low) / many
  const ten = 10 ** Math.floor(Math.log10(rough))
  const part = rough / ten
  const step = (part < 1.5 ? 1 : part < 3.5 ? 2 : part < 7.5 ? 5 : 10) * ten
  const list: number[] = []
  for (let v = Math.ceil(low / step) * step; v <= high; v += step) list.push(Number(v.toPrecision(10)))
  return { list, step }
}

const HOUR = 60 * MINUTE
export const DAY = 24 * HOUR
const MONTH = 30 * DAY
const STEPS = [5, 10, 15, 30, 60, 120, 180, 360, 720]
  .map((m) => m * MINUTE)
  .concat([1, 2, 7, 14].map((d) => d * DAY))
/** Round moments between two others, at least `apart` pixels of `wide` from each other, on the clock of whoever looks. */
export function timesBetween(
  from: number,
  to: number,
  wide: number,
  apart = 78,
): { list: number[]; step: number } {
  const least = ((to - from) / wide) * apart
  const step = STEPS.find((s) => s >= least)
  const list: number[] = []
  if (step) {
    const zone = new Date(to).getTimezoneOffset() * MINUTE
    for (let t = Math.ceil((from - zone) / step) * step + zone; t < to; t += step) list.push(t)
    return { list, step }
  }
  const months = Math.ceil(least / MONTH)
  const d = new Date(from)
  d.setHours(0, 0, 0, 0)
  d.setMonth(Math.ceil((d.getMonth() + 1) / months) * months, 1)
  for (; d.getTime() < to; d.setMonth(d.getMonth() + months)) list.push(d.getTime())
  return { list, step: MONTH }
}
export const isMonths = (step: number) => step >= MONTH

/** The candle that holds this moment, or the nearest one. */
export function barAt(bars: readonly Bar[], step: Step, at: number): number {
  const long = msOf(step)
  let i = Math.round((at - long / 2 - (bars[0]?.at ?? 0)) / long)
  i = Math.max(0, Math.min(bars.length - 1, i))
  while (i > 0 && (bars[i]?.at ?? 0) > at) i--
  return i
}
