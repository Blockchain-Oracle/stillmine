/** Lines of about the same length, which a phone can't do by itself: worked out from how wide each letter is. */
import LOOK from './look.gen.json' with { type: 'json' }
import type { Letters, Node } from './style.ts'

/** The phone has two weights of it. From here on a word is drawn in the heavier one. */
export const BOLD = 550

const WIDTHS = LOOK.letters as Record<string, Record<string, number>>

/** How many, and how long the last one is. */
function lines(words: number[], space: number, room: number, starts: number[]): [many: number, last: number] {
  let n = 1
  let x = 0
  for (const [i, w] of words.entries()) {
    if (x && (starts.includes(i) || x + space + w > room)) {
      n++
      x = w
    } else x += (x ? space : 0) + w
  }
  return [n, x]
}
/** A space that holds an amount and its coin together, so no line ends there. */
const KEPT = '\u00a0'
const UNSEEN = /[\u200b\u200e\u200f\u2060\u2066-\u2069]/g
/** So much of a line is enough for the last one. */
const LEAST = 0.25
/** Some of what's written is never seen: where a line may break, and which way a name is read. */
export const wordsOf = (text: string) =>
  text
    .replace(UNSEEN, '')
    .trim()
    .split(/[ \n\t]+/)
/** Which words begin a line of their own, because the text breaks before them. */
export function startsOf(text: string): number[] {
  const all = text
    .trim()
    .split('\n')
    .map((line) => wordsOf(line).filter(Boolean).length)
  return all.slice(0, -1).map((_, i) => all.slice(0, i + 1).reduce((sum, n) => sum + n, 0))
}
/** How wide a space is, and then each word. Nothing in a script whose letters aren't in our typeface. */
export function widths(text: string, l: Letters): number[] | undefined {
  const of = WIDTHS[l.weight >= BOLD ? '600' : '500'] ?? {}
  const all = [((of[' '] ?? 250) * l.size) / 1000 + l.spacing]
  for (const word of wordsOf(text)) {
    let w = 0
    for (const c of word) {
      const is = of[c === KEPT ? ' ' : c]
      if (is === undefined) return undefined
      w += (is * l.size) / 1000 + l.spacing
    }
    all.push(w)
  }
  return all
}
/** How wide a text is that may not break. Nothing when it fits, or when nobody knows. */
export function sticksOut(text: string, l: Letters, room: number): number | undefined {
  const [space = 0, ...words] = widths(text, l) ?? []
  const wide = words.reduce((all, w) => all + w, (words.length - 1) * space)
  return wide > room - 1 ? Math.ceil(wide) + 1 : undefined
}
/** How wide a text may be, so its lines come out even. Nothing when it's fine as it is. */
export function evenly(
  [space = 0, ...words]: number[],
  l: Letters,
  room: number,
  starts: number[] = [],
): number | undefined {
  const [n, last] = lines(words, space, room, starts)
  if (n < 2) return undefined
  if (l.even === 'last') {
    // Narrower until the last line has company, and never so far that there's one more.
    const enough = room * LEAST
    for (let to = room; last < enough && to > room * (1 - LEAST); to -= 4) {
      const [many, end] = lines(words, space, to, starts)
      if (many > n) break
      if (end >= enough) return Math.ceil(to)
    }
    return undefined
  }
  // Four lines and more are read as a paragraph.
  if (n > 4) return undefined
  let [least, most] = [Math.max(...words), room]
  if (least >= room) return undefined
  while (most - least > 1) {
    const half = (least + most) / 2
    if (lines(words, space, half, starts)[0] > n) least = half
    else most = half
  }
  // A little more than it needs: the phone puts some letters closer together than their widths say, and some not.
  return Math.min(room, Math.ceil(most * 1.01) + 1)
}

const num = (v: unknown) => (typeof v === 'number' ? v : 0)
const sides = (n: Node) =>
  ['paddingStart', 'paddingEnd', 'marginStart', 'marginEnd'].reduce((s, k) => s + num(n.drawn.box[k]), 0)
/** The room across that an element has. Nothing when it shares a line, because then nobody knows yet. */
export function across(n: Node | undefined, screen: number, of?: Node): number | undefined {
  if (!n) return screen
  const { box, lay } = n.drawn
  if (typeof box.width === 'number') return box.width - num(box.paddingStart) - num(box.paddingEnd)
  // One that asks for the whole line has it to itself.
  const shares = lay.row && of?.drawn.box.flexBasis !== '100%'
  if (shares || lay.cols || box.position === 'absolute') return undefined
  const around = across(n.up, screen, n)
  if (around === undefined) return undefined
  const has = around - num(box.marginStart) - num(box.marginEnd)
  return (
    Math.min(has, typeof box.maxWidth === 'number' ? box.maxWidth : has) -
    (sides(n) - num(box.marginStart) - num(box.marginEnd))
  )
}
