/**
 * Every icon, from one drawing: two of the lines every wallet's face is woven from, thick enough for a browser's tab.
 * Needs rsvg-convert (`brew install librsvg`). Run it when the mark or its colours change.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const at = (f) => new URL(`../${f}`, import.meta.url).pathname
const { both, inks } = JSON.parse(readFileSync(at('packages/tokens/tokens.json'), 'utf8'))
const ground = inks.yellow.face.disc

const [WAVES, DEEP, RADIUS, STEPS] = [4, 0.24, 19.4, 240]
/** Each line waves in and out, and one is out where the other is in. */
const line = (turn) =>
  `${Array.from({ length: STEPS }, (_, i) => {
    const a = (i / STEPS) * Math.PI * 2
    const r = RADIUS * (1 + DEEP * Math.cos(WAVES * a + turn))
    return `${i ? 'L' : 'M'}${(32 + r * Math.cos(a)).toFixed(2)} ${(32 + r * Math.sin(a)).toFixed(2)}`
  }).join('')}Z`
const knot = (ink) =>
  `<path d="${line(0)}${line(Math.PI)}" fill="none" stroke="${ink}" stroke-width="4.6" stroke-linejoin="round"/>`
/** `corner` rounds it here. Phones round their own. */
const mark = ({ corner = 17, on = true, box = '0 0 64 64', ink = both.money } = {}) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">${on ? `<rect width="64" height="64" rx="${corner}" fill="${ground}"/>` : ''}${knot(ink)}</svg>\n`

const dir = mkdtempSync(join(tmpdir(), 'icons-'))
const png = (svg, size, file) => {
  const from = join(dir, 'one.svg')
  writeFileSync(from, svg)
  execFileSync('rsvg-convert', ['-w', size, '-h', size, from, '-o', at(file)])
}

for (const app of ['web', 'docs']) writeFileSync(at(`apps/${app}/public/mark.svg`), mark())
for (const size of [16, 32, 48, 128]) png(mark(), size, `apps/extension/public/icon/${size}.png`)
png(mark({ corner: 0 }), 180, 'apps/web/public/touch.png')
png(mark({ corner: 0 }), 1024, 'apps/mobile/assets/icon.png')
// The whole screen is its ground while the phone's app starts.
png(mark({ on: false, ink: inks.yellow.light['field-ink'] }), 1024, 'apps/mobile/assets/splash.png')
// Android cuts its own shape and keeps only the middle two thirds, so the mark is drawn smaller there.
png(mark({ on: false, box: '-16 -16 96 96' }), 1024, 'apps/mobile/assets/adaptive.png')
rmSync(dir, { recursive: true })
