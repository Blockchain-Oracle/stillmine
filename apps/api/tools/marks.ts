/**
 * Cuts each coin's own mark out of its logo, for the faint one behind its graph: a letter or a sign, without the disc it
 * stands on. Run it after a logo was added: `node tools/marks.ts`. Needs ImageMagick.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'

const here = (file: string) => new URL(`../src/market/${file}`, import.meta.url)
const WIDE = 192
const SMALL = 160
/** The colour of a disc is read between these, from its middle. */
const RING = [70, 88] as const

const magick = (input: Buffer, ...how: string[]) => execFileSync('magick', how, { input, maxBuffer: 1e8 })
const middle = (list: number[]) => list.sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0

function markOf(logo: Buffer) {
  const raw = magick(logo, '-background', 'none', '-', '-resize', `${WIDE}x${WIDE}!`, '-depth', '8', 'rgba:-')
  const at = (i: number) =>
    [raw[i * 4], raw[i * 4 + 1], raw[i * 4 + 2], raw[i * 4 + 3]] as [number, number, number, number]
  const far = (i: number) => Math.hypot((i % WIDE) - (WIDE - 1) / 2, Math.floor(i / WIDE) - (WIDE - 1) / 2)
  const all = Array.from({ length: WIDE * WIDE }, (_, i) => i)
  const ring = all.filter((i) => far(i) > RING[0] && far(i) < RING[1])
  const solid = ring.filter((i) => at(i)[3] > 230)
  let mark = all.map((i) => at(i)[3] / 255)
  // Without a disc the whole logo is the mark.
  if (solid.length > ring.length / 2) {
    const base = [0, 1, 2].map((c) => middle(solid.map((i) => at(i)[c] as number)))
    const off = all.map((i) => Math.hypot(...base.map((b, c) => (at(i)[c] as number) - b)))
    const seen = off.filter((_, i) => at(i)[3] > 230 && far(i) < 80).sort((a, b) => a - b)
    const top = seen[Math.floor(seen.length * 0.99)] ?? 0
    if (top < 40) return undefined
    // The edge around a disc isn't part of what stands on it.
    mark = all.map((i) =>
      far(i) > 90 ? 0 : Math.min(1, Math.max(0, ((off[i] as number) / top - 0.28) / 0.4)) * (at(i)[3] / 255),
    )
  }
  const part = mark.filter((m) => m > 0.5).length / all.length
  if (part < 0.02 || part > 0.78) return undefined
  // Sixteen greys are enough for something this faint, and they make it half as large.
  const out = Buffer.alloc(all.length * 4)
  for (const i of all) out[i * 4 + 3] = Math.round((mark[i] as number) * 15) * 17
  return magick(
    out,
    ...[
      '-size',
      `${WIDE}x${WIDE}`,
      '-depth',
      '8',
      'rgba:-',
      '-trim',
      '+repage',
      '-resize',
      `${SMALL}x${SMALL}`,
    ],
    ...[
      '-gravity',
      'center',
      '-background',
      'none',
      '-extent',
      `${SMALL}x${SMALL}`,
      '-channel',
      'A',
      '-posterize',
      '16',
    ],
    ...['+channel', '-strip', '-define', 'png:compression-level=9', '-define', 'png:color-type=4', 'png:-'],
  )
}

/** Flags and photographs: without their colours nothing in them reads as a mark, so the whole logo stands there. */
const WHOLE = /^(flag_|CETES|TESOURO|USTRY|TLT|PEN|ARS)/
const logos: Record<string, string> = JSON.parse(readFileSync(here('logos.json'), 'utf8'))
const marks: Record<string, string> = {}
for (const [id, logo] of Object.entries(logos)) {
  if (WHOLE.test(id)) continue
  const mark = markOf(Buffer.from(logo, 'base64'))
  if (mark) marks[id] = mark.toString('base64')
  else console.log(`${id}: nothing stands out in its logo`)
}
writeFileSync(here('marks.json'), JSON.stringify(marks))
console.log(`${Object.keys(marks).length} marks`)
