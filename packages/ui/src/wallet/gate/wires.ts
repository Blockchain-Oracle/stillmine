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
