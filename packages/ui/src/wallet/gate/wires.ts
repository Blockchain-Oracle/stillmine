/**
 * How a line of ours is worked out and drawn. The wallet's first page and the front page both draw with these, and the
 * front page has nothing to do with the scenes in `lines.ts`.
 */
export type Point = readonly [x: number, y: number]
export type Line = readonly Point[]

/** How many points a line has. */
export const POINTS = 192
export const clamp = (n: number) => Math.min(1, Math.max(0, n))
export const mix = (a: number, b: number, part: number) => a + (b - a) * part
/** How far something is between two moments: it starts and stops gently. */
export const glides = (ms: number, from: number, to: number) => {
  const p = clamp((ms - from) / (to - from))
  return p * p * p * (p * (p * 6 - 15) + 10)
}
/** It lands: a little too far, and back. */
export const lands = (ms: number, from: number, takes = 520) => {
  const p = clamp((ms - from) / takes)
  return p === 0 ? 0 : 1 + 2.2 * (p - 1) ** 3 + 1.2 * (p - 1) ** 2
}
/** A small knock that fades. */
export const knock = (ms: number, at: number) =>
  ms < at ? 0 : Math.exp(-(ms - at) / 130) * Math.sin((ms - at) / 42)

/** Points that stand equally far from each other, so what travels on it does so evenly. */
export function even(line: (u: number) => Point): (u: number) => Point {
  const many = 600
  const all = Array.from({ length: many + 1 }, (_, i) => line(i / many))
  const far = [0]
  for (let i = 1; i <= many; i++) {
    const [p, q] = [all[i - 1] as Point, all[i] as Point]
    far.push((far[i - 1] as number) + Math.hypot(q[0] - p[0], q[1] - p[1]))
  }
  const whole = far[many] as number
  return (u) => {
    const to = clamp(u) * whole
    let [low, high] = [0, many]
    while (high - low > 1) {
      const middle = (low + high) >> 1
      if ((far[middle] as number) < to) low = middle
      else high = middle
    }
    const [p, q] = [all[low] as Point, all[high] as Point]
    const part = (to - (far[low] as number)) / Math.max(1e-6, (far[high] as number) - (far[low] as number))
    return [mix(p[0], q[0], part), mix(p[1], q[1], part)]
  }
}
/** As much of it as is there yet. Never nothing: a wire that short still has a direction. */
export const along = (line: (u: number) => Point, much = 1): Line =>
  Array.from({ length: POINTS }, (_, i) => line((i / (POINTS - 1)) * Math.max(0.002, much)))

/* ---- Woven, as in our icon: four waves round, and how deep they are ---- */
const [WAVES, DEEP] = [4, 0.24]
const woven = (way: 1 | -1) =>
  along(
    even((u) => {
      // It begins at the lower left, where a payment does, and goes on to the right.
      const a = Math.PI * 0.75 - u * Math.PI * 2
      const r = 1 + way * DEEP * Math.cos(WAVES * a)
      return [r * Math.cos(a), r * Math.sin(a)]
    }),
  )
export const [RING, OTHER] = [woven(1), woven(-1)]
export const placed = (ring: Line, radius: number, turn = 0): Line => {
  const [c, s] = [Math.cos(turn) * radius, Math.sin(turn) * radius]
  return ring.map(([x, y]) => [150 + x * c - y * s, 150 + x * s + y * c])
}

/** A line, or the part of it that's there yet. */
export function drawn(line: Line, much = 1): string {
  const to = clamp(much) * (line.length - 1)
  if (to <= 0) return ''
  let d = ''
  for (let i = 0; i <= to; i++) d += said(line[i] as Point, i)
  const [p, q] = [line[Math.floor(to)] as Point, line[Math.ceil(to)] as Point]
  return `${d}${said([mix(p[0], q[0], to % 1), mix(p[1], q[1], to % 1)], 1)}`
}
const said = ([x, y]: Point, i: number) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`

/** The parts of the second line that go over the first: every other time they meet, for as far as it's there. */
export function drawnOver(
  { b, woven: radius, tight, thick }: { b: Line; woven: number; tight: number; thick: number },
  much = 1,
  /** Which of its layers. Each goes on a little further than the one under it, so where it ends is never seen. */
  layer = 0,
): string {
  if (!radius || tight < 0.02) return ''
  const last = POINTS - 1
  const far = (i: number) => Math.hypot((b[i] as Point)[0] - 150, (b[i] as Point)[1] - 150) - radius
  const [p, q] = [b[0] as Point, b[1] as Point]
  const step = Math.max(0.1, Math.hypot(q[0] - p[0], q[1] - p[1]))
  const reach = Math.round((thick * (1 + 0.12 * layer) * tight) / step)
  let [d, met] = ['', 0]
  for (let i = 0; i < last; i++) {
    // They meet where it's as far from the middle as the ring is large.
    if (far(i) < 0 === far(i + 1) < 0 || met++ % 2 || i + reach > much * last) continue
    // Both ends of the ring are the same place.
    d += drawn(Array.from({ length: reach * 2 + 1 }, (_, k) => b[(i - reach + k + last) % last] as Point))
  }
  return d
}

/* ---- Round, as in our icon ---- */
/** Red, green and blue. */
export type Rgb = readonly [number, number, number]
export const DARK: Rgb = [23, 22, 15]
export const WHITE: Rgb = [255, 255, 255]
/** How thick a line is in our icon, as a part of how large its ring is. */
export const ICON = 0.4
/**
 * Light falls on a wire from the upper left. From its edge to where it shines: how wide that is, how far it's moved to
 * the light, both as a part of the wire, and how much of its shade (below 0) or of white is in its colour there.
 */
const STEPS: [wide: number, up: number, more: number][] = [
  [1, 0, -0.44],
  [0.91, 0.03, -0.25],
  [0.8, 0.06, -0.1],
  [0.66, 0.095, 0],
  [0.36, 0.16, 0.09],
  [0.2, 0.185, 0.2],
  [0.08, 0.2, 0.38],
]
/** On a wide screen the ring is so large that each step would be seen as a stripe, so there it goes in thirds. */
const FINE = globalThis.matchMedia?.('(min-width: 860px)').matches ? 3 : 1
const LIGHT = STEPS.flatMap((from, n) =>
  Array.from({ length: STEPS[n + 1] ? FINE : 1 }, (_, k) => {
    const to = STEPS[n + 1] ?? from
    return from.map((x, i) => mix(x, to[i] as number, k / FINE)) as typeof from
  }),
)
export const LAYERS = LIGHT.length
/** Yellow turns to gold in the shade. With black it would look dirty. Every other colour we have just gets darker. */
export const GOLD: Rgb = [150, 72, 0]
const shade = (colour: Rgb): Rgb => {
  const yellow = clamp((colour[0] - colour[2]) / 224)
  return [GOLD[0] * yellow, GOLD[1] * yellow, GOLD[2] * yellow]
}
/** One line as a round wire: what's drawn over each other, from the back to the front. */
export const tube = (thick: number, colour: Rgb) =>
  LIGHT.map(([wide, up, more]) => ({
    stroke: `rgb(${colour.map((c, i) => Math.round(mix(c, more < 0 ? (shade(colour)[i] as number) : 255, Math.abs(more)))).join(', ')})`,
    strokeWidth: (thick * wide).toFixed(2),
    transform: `translate(${(-0.6 * up * thick).toFixed(2)} ${(-up * thick).toFixed(2)})`,
    /** White can't shine any more than it does. */
    isSeen: more <= 0 || Math.min(...colour) < 250,
  }))
/** The same layers of a colour that the page says, and of its shade. */
export const shades = (colour: string, dark: string) =>
  LIGHT.map(([, , more]) =>
    more
      ? `color-mix(in srgb, ${colour}, ${more < 0 ? dark : '#fff'} ${Math.round(Math.abs(more) * 100)}%)`
      : colour,
  )
