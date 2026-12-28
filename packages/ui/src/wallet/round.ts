/**
 * The two lines of our mark, round anything. Wide apart they're the mark. They close round what they came to, they open
 * over what's covered, and they're the frame on paper.
 */
export interface Place {
  /** Its middle. */
  x: number
  y: number
  w: number
  h: number
}
type Point = [x: number, y: number]

const POINTS = 192
const mix = (a: number, b: number, part: number) => a + (b - a) * part
export const between = (a: Place, b: Place, part: number): Place => ({
  ...{ x: mix(a.x, b.x, part), y: mix(a.y, b.y, part) },
  ...{ w: mix(a.w, b.w, part), h: mix(a.h, b.h, part) },
})

/** Along the edge of a box with round corners, from the right and the way a clock goes. `out`: how far off it. */
function along({ x, y, w, h }: Place, r: number, points: number, out: (part: number) => number): Point[] {
  const [wide, high] = [w - 2 * r, h - 2 * r]
  const bend = (Math.PI / 2) * r
  /** The straight parts, and after each of them a corner. The last is the rest of the first. */
  const parts = [high / 2, bend, wide, bend, high, bend, wide, bend, high / 2]
  const whole = parts.reduce((sum, p) => sum + p, 0)
  return Array.from({ length: points }, (_, i) => {
    let left = (i / points) * whole
    let at = 0
    while (at < parts.length - 1 && left > (parts[at] as number)) left -= parts[at++] as number
    const corner = at % 2 === 1
    // A corner turns a quarter further than the straight part before it.
    const turn = (Math.PI / 2) * (at >> 1) + (corner ? left / Math.max(r, 0.01) : 0)
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
    const far = r + out(i / points)
    const [mx, my] = (
      [
        [wide / 2, left],
        [wide / 2, high / 2],
        [wide / 2 - left, high / 2],
        [-wide / 2, high / 2],
        [-wide / 2, high / 2 - left],
        [-wide / 2, -high / 2],
        [left - wide / 2, -high / 2],
        [wide / 2, -high / 2],
        [wide / 2, left - high / 2],
      ] as Point[]
    )[at] as Point
    return [x + mx + far * cos, y + my + far * sin]
  })
}
const drawn = (all: Point[]) =>
  `${all.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')}Z`

/** Round a circle or a pill. `wave`: how far in and out, as a part of how large it is. Four times, as in our mark. */
function round(p: Place, wave: number): Point[] {
  const r = Math.min(p.w, p.h) / 2
  const straight = 2 * (Math.max(p.w, p.h) - 2 * r)
  const times = Math.round(4 + (2 * straight) / (Math.PI * r || 1))
  return along(p, r, POINTS, (part) => r * wave * Math.cos(part * Math.PI * 2 * times))
}
/** Somewhere between two places. Every point goes straight to where it's needed, so the line never opens. */
export function line(from: Place, to: Place, part: number, wave: number): string {
  const [a, b] = [round(from, wave), round(to, wave)]
  return drawn(
    a.map(([x, y], i) => {
      const [tx, ty] = b[i] as Point
      return [mix(x, tx, part), mix(y, ty, part)]
    }),
  )
}
export const ring = (at: Place, wave: number) => drawn(round(at, wave))

/** The frame round a sheet of paper: one line leans out where the other leans in. `off`: how far from its edge. */
export function frame(w: number, h: number, off: number, wave = 3, long = 21): [string, string] {
  const [place, r] = [{ x: w / 2, y: h / 2, w: w - off * 2, h: h - off * 2 }, 10]
  const times = Math.round((2 * (place.w + place.h) - 8 * r + 2 * Math.PI * r) / long)
  const one = (way: number) =>
    drawn(along(place, r, times * 10, (part) => way * wave * Math.cos(part * Math.PI * 2 * times)))
  return [one(1), one(-1)]
}

/** Our two lines along any curve, woven into one thread. They start together and end together. `out`: how far apart. */
export function twist(
  from: Point,
  one: Point,
  two: Point,
  to: Point,
  out = 3.4,
  long = 26,
): [string, string] {
  const at = (i: 0 | 1, t: number) =>
    (1 - t) ** 3 * from[i] + 3 * (1 - t) ** 2 * t * one[i] + 3 * (1 - t) * t * t * two[i] + t ** 3 * to[i]
  const all = Array.from({ length: 97 }, (_, n): Point => [at(0, n / 96), at(1, n / 96)])
  let far = 0
  const run = all.map(([x, y], n) => {
    const [px, py] = all[Math.max(0, n - 1)] as Point
    far += Math.hypot(x - px, y - py)
    return far
  })
  const times = Math.max(1, Math.round((2 * far) / long))
  const side = (way: number) =>
    all
      .map(([x, y], n) => {
        const [ax, ay] = all[Math.max(0, n - 1)] as Point
        const [bx, by] = all[Math.min(96, n + 1)] as Point
        const whole = Math.hypot(bx - ax, by - ay) || 1
        const off = way * out * Math.sin((Math.PI * times * (run[n] as number)) / far)
        return `${n ? 'L' : 'M'}${(x - ((by - ay) / whole) * off).toFixed(1)} ${(y + ((bx - ax) / whole) * off).toFixed(1)}`
      })
      .join('')
  return [side(1), side(-1)]
}
