import assert from 'node:assert/strict'
import { test } from 'node:test'
import { deflateSync } from 'node:zlib'
import { dotsOf } from './png.ts'

/** A picture as a phone writes it: `line` says how each of its lines is written. */
function png(
  wide: number,
  high: number,
  dot: (x: number, y: number) => number[],
  line: number,
  level: number,
) {
  const at = (x: number, y: number, i: number) => (x < 0 || y < 0 ? 0 : (dot(x, y)[i] ?? 0))
  const raw: number[] = []
  for (let y = 0; y < high; y++) {
    raw.push(line)
    for (let x = 0; x < wide; x++)
      for (let i = 0; i < 4; i++) {
        const [a, b, c] = [at(x - 1, y, i), at(x, y - 1, i), at(x - 1, y - 1, i)]
        const p = a + b - c
        const near =
          Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c)
            ? a
            : Math.abs(p - b) <= Math.abs(p - c)
              ? b
              : c
        raw.push((at(x, y, i) - ([0, a, b, (a + b) >> 1, near][line] ?? 0)) & 255)
      }
  }
  const part = (kind: string, is: Uint8Array) => {
    const n = Buffer.alloc(4)
    n.writeUInt32BE(is.length)
    return Buffer.concat([n, Buffer.from(kind), is, Buffer.alloc(4)])
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(wide, 0)
  head.writeUInt32BE(high, 4)
  head.set([8, 6], 8)
  return Buffer.concat([
    Buffer.alloc(8),
    part('IHDR', head),
    part('IDAT', deflateSync(Uint8Array.from(raw), { level })),
    part('IEND', Buffer.alloc(0)),
  ]).toString('base64')
}

test('A coin has the colour of its logo, so its dots come out as they went in', () => {
  const dot = (x: number, y: number) => [
    (x * 7 + y) & 255,
    (y * 31) & 255,
    x === y ? 255 : (x * y) & 255,
    x < 20 ? 255 : 90,
  ]
  const all = Array.from({ length: 40 * 40 }, (_, i) => dot(i % 40, Math.floor(i / 40))).flat()
  for (const line of [0, 1, 2, 3, 4])
    for (const level of [0, 1, 9]) assert.deepEqual(dotsOf(png(40, 40, dot, line, level)), all)
})
