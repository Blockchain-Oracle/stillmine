/**
 * Changing an amount while it's shown in groups: "12,345.6" on screen, "12345.6" kept. The marks between groups are
 * ours, so they never count as typed. What the person types does: a comma is a point on many keyboards.
 */
import { showAmount } from '../money.ts'
import { cleanAmount, plainDigits } from './check.ts'

/** `at`: how many of the kept signs stand before the cursor. */
export interface Typed {
  value: string
  at: number
}

/** Longer than any amount there is, and past what a number holds exactly. It's shown as it was typed. */
const LONGEST = 15
/** What the box shows for what's kept, also halfway: "12." stays "12.". */
export function showTyped(value: string, locale?: string): string {
  const [whole = '', part] = value.split('.')
  const grouped = whole && whole.length <= LONGEST ? showAmount(whole, locale) : whole
  return part === undefined ? grouped : grouped + pointIn(locale) + part
}
export const pointIn = (locale?: string) => showAmount('0.1', locale).charAt(1)
const groupIn = (locale?: string) => showAmount('1000000', locale).replace(/\d/g, '').charAt(0)

/**
 * What was pasted, as it would be typed. With both marks, or one of them more than once, the last says it all: "1,234.5"
 * and "1.234,5" are one number. "1,234" is a thousand only where we'd write a thousand that way too, so what they see is
 * what they pasted.
 */
export function pastedAmount(text: string, locale?: string): string {
  const t = plainDigits(text)
    .replace(/\u066b/g, '.')
    .replace(/\u066c/g, ',')
    .replace(/[^0-9.,]/g, '')
    .replace(/[.,]+$/, '')
  const [dot, comma] = [t.lastIndexOf('.'), t.lastIndexOf(',')]
  if (dot >= 0 && comma >= 0) return cleanAmount(t.replaceAll(dot > comma ? ',' : '.', ''))
  const [first, last] = [t.search(/[.,]/), Math.max(dot, comma)]
  const grouped =
    first === last
      ? /^[1-9]\d{0,2}[.,]\d{3}$/.test(t) && t.charAt(last) === groupIn(locale)
      : /[.,]\d{3}$/.test(t)
  return cleanAmount(grouped ? t.replace(/[.,]/g, '') : t)
}

const isSign = (c: string, point: string) => c === point || (c >= '0' && c <= '9')
const plain = (shown: string, point: string) =>
  [...shown]
    .filter((c) => isSign(c, point))
    .map((c) => (c === point ? '.' : c))
    .join('')

/** What was before the cursor, what came, and what's after it. */
export function joined(before: string, came: string, after: string): Typed {
  const head = before + cleanAmount(came)
  const all = cleanAmount(head + after)
  if (all.startsWith('.')) return { value: `0${all}`, at: Math.min(head.length, all.length) + 1 }
  const value = all.replace(/^0+(?=\d)/, '')
  const zeros = all.length - value.length
  return { value, at: Math.min(Math.max(head.length - zeros, 0), value.length) }
}

/** One of our own keys. `from` and `to` are the ends of what's selected, in what's shown. */
export function pressed(shown: string, from: number, to: number, key: string, point: string): Typed {
  const before = plain(shown.slice(0, from), point)
  const after = plain(shown.slice(to), point)
  if (key !== 'erase') return joined(before, key, after)
  return joined(from === to ? before.slice(0, -1) : before, '', after)
}

/** A real keyboard has changed the box already. `end`: where its cursor is now. `came`: what was typed, if anything. */
export function changed(shown: string, end: number, came: string | null | undefined, point: string): Typed {
  const now = plainDigits(shown)
  const head = now.slice(0, end)
  const typed = plainDigits(came ?? '')
  const own = head.endsWith(typed) ? typed : ''
  return joined(plain(head.slice(0, head.length - own.length), point), own, plain(now.slice(end), point))
}

/** Delete, the one that goes forwards. `was`: what was shown before it. */
export function erasedAhead(was: string, shown: string, end: number, point: string): Typed {
  // Only one of our own marks was there, and that comes straight back. They meant the digit behind it.
  const mark = was.length === shown.length + 1 && !isSign(was.charAt(end), point)
  return changed(mark ? shown.slice(0, end) + shown.slice(end + 1) : shown, end, '', point)
}

/** Where the cursor goes in what's shown. */
export function cursorIn(shown: string, at: number, point: string): number {
  let i = 0
  for (let left = at; left > 0 && i < shown.length; i++) if (isSign(shown.charAt(i), point)) left--
  return i
}
