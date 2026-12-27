/** Draws the receipt on a canvas: the same paper, on the wallet's own colour. Nothing in it comes from anywhere else. */
import { NETWORKS, type NetworkId } from '@stillmine/core/config'
import { encode } from 'uqr'
import { drawn, initial, inkOf, weaveOf } from '../face.tsx'
import { recordOf } from '../pieces.tsx'

export interface Drawn {
  network: NetworkId
  hash: string
  /** Whose picture is on it. */
  who?: string | undefined
  name?: string | undefined
  title: string
  big: string
  under?: string | undefined
  at: number
  /** It came to them. */
  came: boolean
  lines: readonly (readonly [name: string, value: string])[]
  /** Which wallet drew it, for its lines. */
  owner: string
  /** What the code is for, and whose network it is. */
  proof: string
}

const [W, PAD, IN] = [1080, 96, 72]
const FONT = '"Host Grotesk Variable", system-ui, sans-serif'
const font = (weight: number, size: number) => `${weight} ${size}px ${FONT}`
const [PAPER, INK, SOFT] = ['#fcfbf8', '#161512', '#6a675f']
/** So many teeth fit exactly, or one side would lean. */
const TOOTH = (W - PAD * 2) / 30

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

export async function pictureOf(d: Drawn): Promise<Blob> {
  await Promise.all([document.fonts.load(font(640, 40)), document.fonts.load(font(500, 40))])
  const { data, size: squares } = encode(recordOf(d.network, d.hash), { ecc: 'M', border: 0 })
  const each = Math.floor(230 / squares)
  const code = each * squares
  // Everything that's drawn below, one under the other, and as much paper under it as beside it.
  const height =
    110 + (d.who ? 210 : 0) + 84 + 118 + (d.under ? 64 : 0) + 92 + d.lines.length * 72 + 60 + code + IN + 12
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = height + PAD * 2
  const c = canvas.getContext('2d')
  if (!c) throw new Error('No canvas')
  const rtl = document.documentElement.dir === 'rtl'
  const [field = '#0f5c4a', fieldInk = '#fff'] = coloursOf('data-ink', inkOf(d.owner), [
    '--field',
    '--field-ink',
  ])

  c.fillStyle = field
  c.fillRect(0, 0, W, canvas.height)
  // The wallet's own lines, as on its Home.
  const { wave, turn } = weaveOf(d.owner)
  c.strokeStyle = fieldInk
  c.globalAlpha = 0.2
  c.lineWidth = 1.6
  for (let n = 0; n < 34; n++) {
    c.beginPath()
    for (let x = 0; x <= W; x += 12)
      c.lineTo(x, 180 + Math.sin(x / (wave * 2.2) + n * turn) * (90 - n * 1.6) + n * (canvas.height / 34))
    c.stroke()
  }
  c.globalAlpha = 1

  // The paper, torn at both ends.
  const [left, right, top, bottom] = [PAD, W - PAD, PAD, PAD + height]
  c.beginPath()
  c.moveTo(left, top + TOOTH / 2)
  for (let x = left; x < right - 1; x += TOOTH) {
    c.lineTo(x + TOOTH / 2, top)
    c.lineTo(x + TOOTH, top + TOOTH / 2)
  }
  c.lineTo(right, bottom - TOOTH / 2)
  for (let x = right; x > left + 1; x -= TOOTH) {
    c.lineTo(x - TOOTH / 2, bottom)
    c.lineTo(x - TOOTH, bottom - TOOTH / 2)
  }
  c.closePath()
  c.fillStyle = PAPER
  c.fill()

  const middle = W / 2
  const text = (say: string, x: number, y: number, how: string, colour: string, align: CanvasTextAlign) => {
    c.font = how
    c.fillStyle = colour
    c.textAlign = align
    c.fillText(say, x, y)
  }
  let y = top + 110
  if (d.who) {
    const size = 210
    const [disc = '#ddd', letter = '#444', lines = '#fff'] = coloursOf('data-face', inkOf(d.who), [
      '--disc',
      '--mark',
      '--cut',
    ])
    c.save()
    c.translate(middle - size / 2, y)
    c.beginPath()
    c.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2)
    c.fillStyle = disc
    c.fill()
    c.clip()
    c.scale(size / 100, size / 100)
    c.strokeStyle = lines
    c.lineWidth = 1.3
    c.lineJoin = 'round'
    c.stroke(new Path2D(drawn(d.who, false, !!d.name)))
    c.restore()
    if (d.name) {
      c.textBaseline = 'middle'
      text(initial(d.name) ?? '', middle, y + size / 2 + 4, font(600, 84), letter, 'center')
      c.textBaseline = 'alphabetic'
    }
    y += size
  }
  y += 84
  text(d.title, middle, y, font(560, 42), SOFT, 'center')
  y += 118
  let size = 116
  c.font = font(640, size)
  const room = right - left - IN * 2
  size = Math.min(size, (size * room) / c.measureText(d.big).width)
  text(d.big, middle, y, font(640, size), INK, 'center')
  if (d.under) {
    y += 64
    text(d.under, middle, y, font(520, 40), SOFT, 'center')
  }
  y += 92
  const [start, end]: CanvasTextAlign[] = rtl ? ['right', 'left'] : ['left', 'right']
  const [from, to] = rtl ? [right - IN, left + IN] : [left + IN, right - IN]
  for (const [name, value] of d.lines) {
    text(name, from, y, font(480, 38), SOFT, start ?? 'left')
    text(value, to, y, font(580, 38), INK, end ?? 'right')
    y += 72
  }

  // The tear line, and what's under it.
  y += 4
  c.setLineDash([4, 18])
  c.lineCap = 'round'
  c.lineWidth = 5
  c.strokeStyle = '#cfccc3'
  c.beginPath()
  c.moveTo(left + 24, y)
  c.lineTo(right - 24, y)
  c.stroke()
  c.setLineDash([])
  y += 56
  const at = rtl ? right - IN - code : left + IN
  c.fillStyle = INK
  data.forEach((row, r) => {
    row.forEach((on, n) => {
      if (on) c.fillRect(at + n * each, y + r * each, each, each)
    })
  })
  const beside = rtl ? at - 48 : at + code + 48
  text('Stillmine', beside, y + 58, font(660, 50), INK, start ?? 'left')
  const { friendbot, name: net } = NETWORKS[d.network]
  if (friendbot) text(net, to, y + 56, font(580, 38), SOFT, end ?? 'right')
  const words = d.proof.split(' ')
  let [line, under] = ['', y + 116]
  c.font = font(480, 34)
  const wide = Math.abs(to - beside)
  for (const w of words) {
    if (c.measureText(`${line} ${w}`).width > wide) {
      text(line, beside, under, font(480, 34), SOFT, start ?? 'left')
      under += 46
      line = w
    } else line = line ? `${line} ${w}` : w
  }
  text(line, beside, under, font(480, 34), SOFT, start ?? 'left')

  return new Promise((yes, no) =>
    canvas.toBlob((b) => (b ? yes(b) : no(new Error('No picture'))), 'image/png'),
  )
}
