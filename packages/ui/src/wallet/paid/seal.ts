/**
 * A code as a seal: round, with somebody's face in its middle. A camera reads the square in it. The face covers what the
 * code can repair by itself, and the pale dots round the square only fill the circle.
 *
 * It's drawn on a canvas, since every dot moves by itself: outwards from the face when it comes, and back into it.
 */
import { encode } from 'uqr'

/** How big the face is, and the empty room for it, as parts of the whole. */
export const FACE = 0.175
const CLEAR = 0.205
/** Empty squares a camera needs round the code. */
const QUIET = 2
/** With more than this it's a request. */
const LONG = 100

/** Everything in parts of the seal: 0 is its middle and 1 is its edge. */
export interface Dot {
  x: number
  y: number
  /** One square of the code. */
  each: number
  /** How far out it is. */
  far: number
  /** Whether a camera reads it. */
  real: boolean
  /** One of the three corners it's found by. */
  eye?: boolean
}

/** Always the same for the same place, so nothing outside the square flickers while they type. */
const chance = (x: number, y: number) => {
  let h = Math.imul((x * 73_856_093) ^ (y * 19_349_663), 2246822507)
  h ^= h >>> 13
  return ((Math.imul(h, 3266489909) ^ (h >>> 16)) >>> 0) / 2 ** 32
}

/** The same key is the same dot, so only what's different has to move. */
export function sealOf(text: string): Map<string, Dot> {
  // An address has few squares, so more of them can be lost. A request has many, and there bigger ones are worth more.
  const { data, size: n } = encode(text, { ecc: text.length > LONG ? 'M' : 'Q', border: 0 })
  const half = n / 2
  const reach = half * Math.SQRT2 + 0.9
  const dots = new Map<string, Dot>()
  const put = (x: number, y: number, more: Pick<Dot, 'real' | 'eye'>) =>
    dots.set(`${n} ${x} ${y}`, {
      ...{ x: x / reach, y: y / reach, each: 1 / reach, far: Math.hypot(x, y) / reach },
      ...more,
    })
  const [near, there] = [3.5 - half, half - 3.5]
  put(near, near, { real: true, eye: true })
  put(there, near, { real: true, eye: true })
  put(near, there, { real: true, eye: true })
  const isEye = (c: number, r: number) => (r < 7 && (c < 7 || c >= n - 7)) || (c < 7 && r >= n - 7)
  data.forEach((row, r) => {
    row.forEach((on, c) => {
      const [x, y] = [c + 0.5 - half, r + 0.5 - half]
      if (on && !isEye(c, r) && Math.hypot(x, y) > reach * CLEAR) put(x, y, { real: true })
    })
  })
  const last = Math.ceil(reach)
  for (let y = -last; y <= last; y++)
    for (let x = -last; x <= last; x++) {
      if (Math.max(Math.abs(x), Math.abs(y)) <= half + QUIET || Math.hypot(x, y) > reach - 1.1) continue
      if (chance(x, y) < 0.52) put(x, y, { real: false })
    }
  return dots
}

/** `size`: across, in the canvas's own units. Each dot with how much there is of it, from 0 to 1. */
export function drawSeal(
  c: CanvasRenderingContext2D,
  dots: Iterable<readonly [Dot, number]>,
  size: number,
  dark: string,
) {
  const all = [...dots]
  c.save()
  c.translate(size / 2, size / 2)
  c.scale(size / 2, size / 2)
  for (const real of [false, true]) {
    c.fillStyle = dark
    // The others only fill the circle, so thinly that no camera takes them for part of the code.
    c.globalAlpha = real ? 1 : 0.1
    c.beginPath()
    for (const [d, much] of all) {
      if (d.real !== real || d.eye || much <= 0) continue
      const r = 0.48 * d.each * much
      c.moveTo(d.x + r, d.y)
      c.arc(d.x, d.y, r, 0, Math.PI * 2)
    }
    c.fill()
  }
  for (const [d, much] of all) {
    if (!d.eye || much <= 0) continue
    const box = (side: number, round: number) => {
      const s = side * d.each * much
      c.roundRect(d.x - s / 2, d.y - s / 2, s, s, round * d.each * much)
    }
    c.beginPath()
    box(7, 2.2)
    box(5, 1.3)
    c.fill('evenodd')
    c.beginPath()
    box(3, 0.9)
    c.fill()
  }
  c.restore()
}
