/** What our pictures are drawn with: the wallet's own colour and lines, and people's faces. */
import { drawn, initial, inkOf, weaveOf } from '../face.tsx'

/** How wide every one of them is. */
export const W = 1080
const FONT = '"Host Grotesk Variable", system-ui, sans-serif'
export const font = (weight: number, size: number) => `${weight} ${size}px ${FONT}`
export const [PAPER, INK, SOFT] = ['#ffffff', '#111110', '#63635e']
export const fonts = () =>
  Promise.all([document.fonts.load(font(640, 40)), document.fonts.load(font(500, 40))])

/** What a colour's name stands for, on this page. */
function coloursOf(attribute: string, ink: string, names: readonly string[]) {
  const el = document.createElement('span')
  el.setAttribute(attribute, ink)
  document.body.append(el)
  const css = getComputedStyle(el)
  const all = names.map((n) => css.getPropertyValue(n).trim())
  el.remove()
  return all
}
/** The wallet's own colour, dark enough to be a line on white. */
export function lineOf(owner: string) {
  const [field = '#0f5c4a', ink = '#fff'] = coloursOf('data-ink', inkOf(owner), ['--field', '--field-ink'])
  // Those that carry dark writing are light themselves.
  return ink.toLowerCase().startsWith('#ff') ? field : `color-mix(in oklab, ${field} 72%, ${INK})`
}

/** White, with the wallet's own lines across it in its colour, as on its Home. */
export function linesOn(c: CanvasRenderingContext2D, owner: string, height: number) {
  c.fillStyle = PAPER
  c.fillRect(0, 0, W, height)
  const { wave, turn } = weaveOf(owner)
  c.strokeStyle = lineOf(owner)
  c.globalAlpha = 0.24
  c.lineWidth = 1.6
  for (let n = 0; n < 34; n++) {
    c.beginPath()
    for (let x = 0; x <= W; x += 12)
      c.lineTo(x, 180 + Math.sin(x / (wave * 2.2) + n * turn) * (90 - n * 1.6) + n * (height / 34))
    c.stroke()
  }
  c.globalAlpha = 1
}

/** `x` and `y`: its middle. */
export function faceOn(
  c: CanvasRenderingContext2D,
  of: string,
  name: string | undefined,
  x: number,
  y: number,
  size: number,
) {
  const [disc = '#ddd', letter = '#444', lines = '#fff'] = coloursOf('data-face', inkOf(of), [
    '--disc',
    '--mark',
    '--cut',
  ])
  c.save()
  c.translate(x - size / 2, y - size / 2)
  c.beginPath()
  c.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2)
  c.fillStyle = disc
  c.fill()
  c.clip()
  c.scale(size / 100, size / 100)
  c.strokeStyle = lines
  c.lineWidth = 1.3
  c.lineJoin = 'round'
  c.stroke(new Path2D(drawn(of, false, !!name)))
  c.restore()
  if (!name) return
  c.textBaseline = 'middle'
  words(c)(initial(name) ?? '', x, y + size / 52, font(600, size * 0.4), letter, 'center')
  c.textBaseline = 'alphabetic'
}

export const words =
  (c: CanvasRenderingContext2D) =>
  (say: string, x: number, y: number, how: string, colour: string, align: CanvasTextAlign) => {
    c.font = how
    c.fillStyle = colour
    c.textAlign = align
    c.fillText(say, x, y)
  }

export const blob = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((yes, no) =>
    canvas.toBlob((b) => (b ? yes(b) : no(new Error('No picture'))), 'image/png'),
  )
