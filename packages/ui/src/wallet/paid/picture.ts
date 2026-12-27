/** Their code as a picture, to put in a chat or on a counter. With an amount, it asks for exactly that. */
import { NETWORKS, type NetworkId } from '@stillmine/core/config'
import { toUnits } from '@stillmine/core/money'
import type { Ask } from '@stillmine/core/people/links'
import { ltr } from '@stillmine/core/say'
import { short } from '@stillmine/core/words'
import { codeOf, exact } from '../pieces.tsx'
import { blob, faceOn, font, fonts, INK, lineOf, linesOn, PAPER, SOFT, W, words } from '../send/canvas.ts'
import { rings } from '../send/portrait.tsx'
import { inCode } from './asked.ts'
import { drawSeal, FACE, sealOf } from './seal.ts'

const DISC = 780

/** As many lines as it needs, and never more than two. Chinese has no spaces to break it at. */
function linesOf(c: CanvasRenderingContext2D, text: string): string[] {
  const fits = (line: string) => c.measureText(line.trimEnd()).width < W - 200
  const lines: string[] = []
  for (const word of text.split(/(?<=\s)/))
    for (const bit of fits(word) ? [word] : [...word]) {
      const last = lines.at(-1)
      if (last !== undefined && fits(last + bit)) lines[lines.length - 1] = last + bit
      else lines.push(bit)
    }
  return lines.length > 2 ? [lines[0] ?? '', `${lines[1]?.trimEnd()}…`] : lines.filter(Boolean)
}

export async function cardOf(d: {
  owner: string
  name: string
  network: NetworkId
  ask?: Ask | undefined
}): Promise<Blob> {
  await fonts()
  const canvas = document.createElement('canvas')
  const c = canvas.getContext('2d')
  if (!c) throw new Error('No canvas')
  const { friendbot, name: net } = NETWORKS[d.network]
  const say = words(c)
  c.font = font(520, 44)
  const note = linesOf(c, d.ask?.note ?? '')
  canvas.width = W
  canvas.height = 96 + DISC * 1.19 + (d.ask ? 210 + note.length * 60 : 150) + 130
  linesOn(c, d.owner, canvas.height)

  const middle = W / 2
  let y = 96 + (DISC * 1.19) / 2
  c.save()
  c.translate(middle - (DISC * 1.19) / 2, y - (DISC * 1.19) / 2)
  c.scale((DISC * 1.19) / 200, (DISC * 1.19) / 200)
  c.fillStyle = PAPER
  c.beginPath()
  c.arc(100, 100, 98, 0, Math.PI * 2)
  c.fill()
  c.strokeStyle = lineOf(d.owner)
  c.lineWidth = 0.28
  c.stroke(new Path2D(rings(d.owner, 89, 5)))
  c.restore()
  c.save()
  c.translate(middle - DISC / 2, y - DISC / 2)
  const dots = [...sealOf(d.ask ? inCode(d.ask) : d.owner).values()].map((dot) => [dot, 1] as const)
  drawSeal(c, dots, DISC, INK)
  c.restore()
  faceOn(c, d.owner, d.name, middle, y, DISC * FACE)

  y += (DISC * 1.19) / 2
  if (d.ask) {
    const sum = ltr(`${exact(toUnits(d.ask.amount ?? '0'))}\u00a0${codeOf(d.ask.coin)}`)
    y += 140
    c.font = font(640, 124)
    say(sum, middle, y, font(640, Math.min(124, (124 * (W - 160)) / c.measureText(sum).width)), INK, 'center')
    y += 10
    for (const line of note) {
      y += 60
      say(line, middle, y, font(520, 44), SOFT, 'center')
    }
  } else {
    y += 84
    say(d.name, middle, y, font(640, 60), INK, 'center')
  }
  y = canvas.height - 72
  const rtl = document.documentElement.dir === 'rtl'
  const [start, end] = rtl ? [W - 80, 80] : [80, W - 80]
  say('Stillmine', start, y, font(660, 46), INK, rtl ? 'right' : 'left')
  say(short(d.owner), middle, y, font(520, 38), SOFT, 'center')
  if (friendbot) say(net, end, y, font(580, 38), INK, rtl ? 'left' : 'right')
  return blob(canvas)
}
