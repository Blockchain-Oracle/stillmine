/** Draws the receipt on a canvas: the same paper, on white with the wallet's own lines. Nothing in it comes from anywhere else. */
import { NETWORKS, type NetworkId } from '@stillmine/core/config'
import { encode } from 'uqr'
import { recordOf } from '../pieces-more.tsx'
import { blob, faceOn, font, fonts, INK, linesOn, PAPER, SOFT, W, words } from './canvas.ts'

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

const [PAD, IN] = [96, 72]
/** So many teeth fit exactly, or one side would lean. */
const TOOTH = (W - PAD * 2) / 30

export async function pictureOf(d: Drawn): Promise<Blob> {
  await fonts()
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
  linesOn(c, d.owner, canvas.height)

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
  c.shadowColor = 'rgb(10 10 8 / 0.24)'
  c.shadowBlur = 48
  c.shadowOffsetY = 14
  c.fill()
  c.shadowColor = 'transparent'

  const middle = W / 2
  const text = words(c)
  let y = top + 110
  if (d.who) {
    faceOn(c, d.who, d.name, middle, y + 105, 210)
    y += 210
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
  let [line, under] = ['', y + 116]
  c.font = font(480, 34)
  const wide = Math.abs(to - beside)
  for (const w of d.proof.split(' ')) {
    if (c.measureText(`${line} ${w}`).width > wide) {
      text(line, beside, under, font(480, 34), SOFT, start ?? 'left')
      under += 46
      line = w
    } else line = line ? `${line} ${w}` : w
  }
  text(line, beside, under, font(480, 34), SOFT, start ?? 'left')

  return blob(canvas)
}
