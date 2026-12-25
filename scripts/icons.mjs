/**
 * Every icon, from one drawing: a coin that stays still, with the light on behind it. Colours come from the tokens.
 * Needs rsvg-convert (`brew install librsvg`). Run it when the mark or the lamp's colours change.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const at = (f) => new URL(`../${f}`, import.meta.url).pathname
const { both } = JSON.parse(readFileSync(at('packages/tokens/tokens.json'), 'utf8'))

const LIGHT = `<defs><radialGradient id="light" cx=".5" cy=".5" r=".75"><stop stop-color="${both['lamp-core']}"/><stop offset=".6" stop-color="${both.lamp}"/><stop offset="1" stop-color="${both['lamp-edge']}"/></radialGradient><radialGradient id="glow"><stop offset=".58" stop-color="#fff7dc"/><stop offset=".78" stop-color="#ffe29a"/><stop offset="1" stop-color="${both.lamp}" stop-opacity="0"/></radialGradient></defs>`
const COIN = `<circle cx="32" cy="32" r="27" fill="url(#glow)"/><circle cx="32" cy="32" r="16" fill="${both.money}"/>`
/** `corner` rounds it here. Phones round their own. */
const mark = ({ corner = 15, ground = true, box = '0 0 64 64' } = {}) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">${LIGHT}${ground ? `<rect width="64" height="64" rx="${corner}" fill="url(#light)"/>` : ''}${COIN}</svg>\n`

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
png(mark(), 1024, 'apps/mobile/assets/splash.png')
// Android cuts its own shape and keeps only the middle two thirds, so the coin is drawn smaller there.
png(mark({ ground: false, box: '-16 -16 96 96' }), 1024, 'apps/mobile/assets/adaptive.png')
rmSync(dir, { recursive: true })
