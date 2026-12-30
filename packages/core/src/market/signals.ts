/** The lines traders lay over candles, worked out from the prices each one ended at. As old as trading by hand, and the same everywhere. */
export interface Signals {
  /** The average of the last twenty. */
  mean: (number | undefined)[]
  /** Two usual steps over and under that average: Bollinger's bands. */
  over: (number | undefined)[]
  under: (number | undefined)[]
  /** From 0 to 100: how much of the last fourteen steps went up. */
  strength: (number | undefined)[]
  /** Its short average minus its long one, and the average of that. */
  gap: (number | undefined)[]
  signal: (number | undefined)[]
}

const [MEAN, WIDE, STRENGTH] = [20, 2, 14]
const [SHORT, LONG, SMOOTH] = [12, 26, 9]

/** Newer ones count for more. */
function leaning(list: readonly (number | undefined)[], n: number): (number | undefined)[] {
  let last: number | undefined
  return list.map((x) => {
    if (x !== undefined) last = last === undefined ? x : last + (x - last) * (2 / (n + 1))
    return x === undefined ? undefined : last
  })
}

export function signalsOf(closes: readonly number[]): Signals {
  const some = closes.map((_, i) => (i < MEAN - 1 ? [] : closes.slice(i - MEAN + 1, i + 1)))
  const mean = some.map((l) => (l.length ? l.reduce((a, b) => a + b, 0) / MEAN : undefined))
  const step = some.map((l, i) => Math.sqrt(l.reduce((a, b) => a + (b - (mean[i] as number)) ** 2, 0) / MEAN))
  const band = (way: number) => mean.map((m, i) => m && m + way * WIDE * (step[i] as number))
  let [up, down] = [0, 0]
  const strength = closes.map((c, i) => {
    if (!i) return undefined
    const by = c - (closes[i - 1] as number)
    // The first fourteen are a plain average, and each one after that pushes the oldest out a little.
    const [was, now] = i <= STRENGTH ? [1, 1 / STRENGTH] : [(STRENGTH - 1) / STRENGTH, 1 / STRENGTH]
    up = up * was + Math.max(by, 0) * now
    down = down * was + Math.max(-by, 0) * now
    return i < STRENGTH ? undefined : up + down ? (100 * up) / (up + down) : 50
  })
  const [short, long] = [leaning(closes, SHORT), leaning(closes, LONG)]
  const gap = closes.map((_, i) => (i < LONG - 1 ? undefined : (short[i] as number) - (long[i] as number)))
  return { mean, over: band(1), under: band(-1), strength, gap, signal: leaning(gap, SMOOTH) }
}
