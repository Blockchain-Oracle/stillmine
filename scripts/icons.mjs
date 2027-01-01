/**
 * Every icon, from one picture: the ring of our front page, one black line and one white, woven into each other.
 * Needs ImageMagick (`brew install imagemagick`). Run it when the ring or its ground changes.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const at = (f) => new URL(`../${f}`, import.meta.url).pathname
const { inks } = JSON.parse(readFileSync(at('packages/tokens/tokens.json'), 'utf8'))
const RING = at('apps/web/src/front/pics/knot.webp')
/** Drawn larger and made small once, so its edges stay clean. */
const FINE = 4

/** `ring`: how much of it the ring fills. `corner` rounds it here, as a part of its side. Phones round their own. */
function icon(file, { size, ring, corner = 0, on = true }) {
  const [side, wide] = [Math.min(size * FINE, 2048), Math.round(Math.min(size * FINE, 2048) * ring)]
  // A round rectangle whose corners are 0 isn't drawn at all, and the iPhone puts white where there's nothing.
  const [shape, bend] = corner ? ['roundrectangle', ` ${side * corner},${side * corner}`] : ['rectangle', '']
  const ground = `${shape} 0,0 ${side - 1},${side - 1}${bend}`
  execFileSync('magick', [
    ...['-size', `${side}x${side}`, 'xc:none'],
    ...(on ? ['-fill', inks.yellow.face.disc, '-draw', ground] : []),
    ...['(', RING, '-resize', `${wide}x${wide}`, ')', '-gravity', 'center', '-composite'],
    ...[
      '-filter',
      'Lanczos',
      '-resize',
      `${size}x${size}`,
      '-strip',
      '-depth',
      '8',
      '-define',
      'png:color-type=6',
      at(file),
    ],
  ])
  const whole = execFileSync('magick', [at(file), '-format', '%[opaque]', 'info:']).toString()
  if (on && !corner && whole !== 'True') throw new Error(`${file} has holes in its ground`)
}

const CORNER = 0.266
/** The smaller it is, the more of it is ring. */
const small = (size) => ({ size, corner: CORNER, ring: size < 40 ? 1.02 : size < 100 ? 0.95 : 0.9 })
for (const app of ['web', 'docs']) {
  icon(`apps/${app}/public/mark.png`, small(192))
  const sizes = [16, 32, 48]
  for (const size of sizes) icon(`apps/${app}/public/${size}.png`, small(size))
  const all = sizes.map((size) => at(`apps/${app}/public/${size}.png`))
  execFileSync('magick', [...all, at(`apps/${app}/public/favicon.ico`)])
  execFileSync('rm', all)
}
for (const size of [16, 32, 48, 128]) icon(`apps/extension/public/icon/${size}.png`, small(size))
// Beside our name, on every surface. Only the ring, as it stands on every colour we have.
icon('packages/ui/src/logos/ring.webp', { size: 256, ring: 1, on: false })
// On the pictures that links to a coin have in a chat. They're white, where half of the ring would be lost.
icon('apps/api/src/links/ring.png', small(112))
icon('apps/extension/src/mark.webp', { ...small(96) })
icon('apps/web/public/touch.png', { size: 180, ring: 0.86 })
icon('apps/mobile/assets/icon.png', { size: 1024, ring: 0.84 })
// The whole screen is its ground while the phone's app starts.
// Its ring is as wide as the one `src/opening.tsx` goes on with.
icon('apps/mobile/assets/splash.png', { size: 1024, ring: 0.78, on: false })
// Android cuts its own shape and keeps only the middle two thirds, so the ring is drawn smaller there.
icon('apps/mobile/assets/adaptive.png', { size: 1024, ring: 0.59, on: false })
