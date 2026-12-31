/**
 * Today's market as one falling line: everything hangs on it from what rose most to what fell most, and the dotted line is
 * where they all began. Only where things stand is worked out here. The website and the phone each draw it themselves.
 */
import { type Ago, inOrder, moved, type Thing } from '@stillmine/core/market'

/** The most traded, and Lumens, which is what this wallet is about. */
const MOST = 17
export function hungOn(things: readonly Thing[]): Thing[] {
  const some = things.filter((t) => !t.thin && t.kind !== 'bill' && t.kind !== 'cash')
  const lumens = some.find((t) => t.id === 'native')
  const rest = inOrder(some, 'volume').filter((t) => t !== lumens)
  return lumens ? [...rest.slice(0, MOST - 1), lumens] : rest.slice(0, MOST)
}
/** One of them with how far it came. */
export type Ranked = readonly [thing: Thing, by: number]
export const ranked = (things: readonly Thing[], ago: Ago): Ranked[] =>
  things
    .flatMap((t): Ranked[] => {
      const by = moved(t, ago)
      return by === undefined ? [] : [[t, by]]
    })
    .sort((a, b) => b[1] - a[1])

/** Points along the line. */
const N = 96
const mix = (a: number, b: number, k: number) => a + (b - a) * k
/** The room beside it, over it and under it, and how much width a logo needs. */
const [PAD, TOP, ROOM] = [28, 68, 40]
/** Something that rose 40% isn't drawn ten times as high as 4%. */
const eased = (by: number) => Math.sign(by) * Math.abs(by * 100) ** 0.62
/** A day on which nothing happened looks like one. */
const LEAST = 0.35

export interface Hung {
  x: number
  y: number
  /** Drawn in full. The others are dots between them, and grow under a finger. */
  big: boolean
}
export interface Slope {
  w: number
  h: number
  /** Where they all began. */
  zero: number
  ys: number[]
  at: Record<string, Hung>
  /** Each one's colour, where it hangs. */
  tints: [at: number, tint: string][]
}

/** A curve through all of them that only falls where they fall: it never dips below a logo and comes back up. */
function through(points: readonly (readonly [number, number])[]): number[] {
  const n = points.length
  const p = (i: number) => points[i] ?? ([0, 0] as const)
  const steep = Array.from({ length: n - 1 }, (_, i) => (p(i + 1)[1] - p(i)[1]) / (p(i + 1)[0] - p(i)[0]))
  const lean = points.map((_, i) => {
    const [a, b] = [steep[i - 1], steep[i]]
    if (a === undefined || b === undefined) return a ?? b ?? 0
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
  })
  let i = 0
  return Array.from({ length: N + 1 }, (_, k) => {
    const x = mix(p(0)[0], p(n - 1)[0], k / N)
    while (i < n - 2 && x > p(i + 1)[0]) i++
    const wide = p(i + 1)[0] - p(i)[0]
    const s = (x - p(i)[0]) / wide
    const [q, c] = [s * s, s * s * s]
    return (
      (2 * c - 3 * q + 1) * p(i)[1] +
      (c - 2 * q + s) * wide * (lean[i] ?? 0) +
      (3 * q - 2 * c) * p(i + 1)[1] +
      (c - q) * wide * (lean[i + 1] ?? 0)
    )
  })
}
const softened = (ys: number[]) =>
  ys.map((_, i) => {
    const near = ys.slice(Math.max(0, i - 2), i + 3)
    return near.reduce((a, b) => a + b) / near.length
  })

/** `flat`: before anything is known, everything is still where it began. */
export function slopeOf(list: readonly Ranked[], w: number, h: number, flat?: boolean): Slope | undefined {
  const n = list.length
  if (n < 3 || !w || !h) return undefined
  const foot = h > 280 ? 70 : 60
  const by = list.map(([, b]) => eased(b))
  const [high, low] = [Math.max(LEAST, ...by), Math.min(-LEAST, ...by)]
  const level = (v: number) => TOP + ((high - v) / (high - low)) * (h - TOP - foot)
  const zero = level(0)
  // As many as fit are drawn in full, evenly. The others stand evenly between those.
  const shown = Math.max(2, Math.min(n, Math.floor((w - PAD * 2) / ROOM) + 1))
  const full = Array.from({ length: shown }, (_, i) => Math.round((i / (shown - 1)) * (n - 1)))
  const across = (i: number) => {
    const k = full.findIndex((one) => one >= i)
    const [to, from] = [full[k] ?? 0, full[k - 1] ?? 0]
    return PAD + ((k - (to === from ? 0 : (to - i) / (to - from))) / (shown - 1)) * (w - PAD * 2)
  }
  const points = by.map((v, i) => [across(i), flat ? zero : level(v)] as const)
  const p = (i: number) => points.at(i) ?? ([0, zero] as const)
  /** It goes on a little the way it was going, past the first and the last. */
  const on = 0.3
  const ys = softened(
    softened(
      through([
        [0, p(0)[1] - (p(1)[1] - p(0)[1]) * on],
        ...points,
        [w, p(-1)[1] + (p(-1)[1] - p(-2)[1]) * on],
      ]),
    ),
  )
  const at: Slope['at'] = {}
  list.forEach(([t], i) => {
    const x = across(i)
    at[t.id] = { x, y: heightOn(ys, w, x), big: full.includes(i) }
  })
  return { w, h, zero, ys, at, tints: list.map(([t], i) => [across(i) / w, t.tint]) }
}
/** Nothing is known yet: only the line, flat, where everything will begin. */
export const flatIn = (w: number, h: number): Slope => {
  const zero = Math.round(h * 0.42)
  return { w, h, zero, ys: Array(N + 1).fill(zero), at: {}, tints: [] }
}
const heightOn = (ys: readonly number[], w: number, x: number) => {
  const i = Math.max(0, Math.min(N, (x / w) * N))
  return mix(ys[Math.floor(i)] ?? 0, ys[Math.min(N, Math.floor(i) + 1)] ?? 0, i % 1)
}

/** Part of the way from one picture to the next. */
export function between(was: Slope, to: Slope, k: number): Slope {
  return {
    ...to,
    zero: mix(was.zero, to.zero, k),
    ys: to.ys.map((y, i) => mix(was.ys[i] ?? y, y, k)),
    at: Object.fromEntries(
      Object.entries(to.at).map(([id, b]) => {
        const a = was.at[id] ?? b
        return [id, { ...b, x: mix(a.x, b.x, k), y: mix(a.y, b.y, k) }]
      }),
    ),
  }
}

/** The line itself, and the waves that hang under it, each paler than the one above. */
export function drawnOf({ ys, w, h }: Slope): { line: string; waves: { d: string; pale: number }[] } {
  const x = (i: number) => (i / N) * w
  const path = (some: readonly number[], every: number) =>
    some.map((y, i) => (i % every ? '' : `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y.toFixed(1)}`)).join('')
  const many = w > 600 ? 17 : 14
  return {
    line: path(ys, 1),
    waves: Array.from({ length: many }, (_, j) => {
      const deep = ((j + 1) / many) ** 1.12
      const near = 1 + Math.round((j + 1) * 0.9)
      const hung = ys.map((y, i) => {
        const some = ys.slice(Math.max(0, i - near), i + near + 1)
        const calm = some.reduce((a, b) => a + b) / some.length
        // Never over the line, and more and more of a wave the lower it lies.
        return mix(Math.max(calm, y), h + 3, deep) + 5 * deep * Math.sin(x(i) / 74 + (j + 1) * 0.5)
      })
      return { d: path(hung, 2), pale: 0.95 * (1 - deep * 0.78) }
    }),
  }
}

/** The one nearest to a finger. `big`: only those that can be seen in full. */
export function nearest({ at }: Slope, x: number, big?: boolean): { id: string; far: number } | undefined {
  return Object.entries(at)
    .filter(([, one]) => !big || one.big)
    .map(([id, one]) => ({ id, far: Math.abs(one.x - x) }))
    .sort((a, b) => a.far - b.far)[0]
}
