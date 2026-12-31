/**
 * An amount while it's typed: in their own money, or in a coin. It's kept the way they wrote it, and everything else is
 * worked out from that, in whole units. One set of sums for every page that asks "how much".
 */
import { fromUnits, toUnits } from '@stillmine/core/money'
import { parseAmount } from '@stillmine/core/send/check'

/** Their own money, where otherwise a coin's id stands. */
export const MONEY = 'money'
const DIGITS = 7

/** `usd`: what one of it costs. Missing: nobody knows. */
export interface Priced {
  id: string
  usd?: number | undefined
}
export interface Ground {
  /** The coin that leaves, and all of it that can. */
  from: Priced & { free: bigint }
  /** The coin it can also be typed in: the one that leaves, or the one that comes. */
  other?: Priced | undefined
  /** What a dollar is in their money, and how many digits that has after the point. */
  rate: number
  places: number
  /** What the three buttons say: so many dollars, or so much of what they have, in hundredths. */
  quick: { dollars: readonly number[] } | { parts: readonly number[] }
}
interface Written {
  text: string
  /** `MONEY`, or a coin's id. */
  unit: string
  /** The button it came from. `max` is all they have, to the last unit, whatever the text says. */
  part?: number | 'max' | undefined
}
export interface Sum extends Written {
  /** What stood there before they turned it round. Nothing was typed since, so turning back brings it back. */
  was?: Written | undefined
}

/** A number as somebody would type it, never rounded up. The crumb undoes what binary loses. */
export const cut = (n: number, digits: number) => {
  const at = 10 ** digits
  const [whole = '0', part = ''] = (Math.floor(n * at + 1e-6) / at).toFixed(digits).split('.')
  const rest = part.replace(/0+$/, '')
  return rest ? `${whole}.${rest}` : whole
}
/** So many digits say enough about a coin that costs this. */
const digitsAt = (usd?: number) => (usd === undefined || usd < 0.001 ? 0 : usd < 10 ? 2 : usd < 1_000 ? 4 : 6)
/** 1, 2 or 5 with zeros: the round number nearest to each. No two are the same: the later one is a step larger then. */
export const rounds = (all: readonly number[]) => {
  let before = 0
  return all.map((n) => {
    const step = 10 ** Math.floor(Math.log10(n))
    const off = (k: number) => Math.abs(Math.log((k * step) / n))
    const near = [1, 2, 5, 10].reduce((a, b) => (off(b) < off(a) ? b : a)) * step
    // A crumb more, because these are only as exact as binary is.
    before = near > before * 1.001 ? near : near * (`${near / step}`.startsWith('2') ? 2.5 : 2)
    return before
  })
}

const count = (units: bigint) => Number(units) / 10 ** DIGITS
/** One of a coin, in their money. */
const each = (p: Priced, g: Ground) => (p.usd ? p.usd * g.rate : undefined)
const inMoney = (n: number, g: Ground) => {
  const text = cut(n, g.places)
  // Money is written with both of its digits, or with none.
  return text.includes('.') ? Number(text).toFixed(g.places) : text
}
const coinIn = (unit: string, g: Ground) =>
  unit === g.from.id ? g.from : unit === g.other?.id ? g.other : undefined

/** All they have of it, in their money. */
export const mostOf = (g: Ground) => count(g.from.free) * (each(g.from, g) ?? 0)

/** What leaves for it, or what comes, when that's what they wrote. Nothing, while there's no amount. */
export function saysOf(s: Sum, g: Ground): { gives?: bigint; gets?: bigint } {
  if (s.part === 'max') return g.from.free > 0n ? { gives: g.from.free } : {}
  if (typeof s.part === 'number' && 'parts' in g.quick) {
    const gives = (g.from.free * BigInt(g.quick.parts[s.part] ?? 0)) / 100n
    return gives > 0n ? { gives } : {}
  }
  const typed = parseAmount(s.text)
  if (!typed) return {}
  if (s.unit === g.from.id) return { gives: typed }
  if (s.unit !== MONEY) return { gets: typed }
  const one = each(g.from, g)
  if (!one) return {}
  const units = one === 1 ? typed : BigInt(Math.floor((Number(s.text) / one) * 10 ** DIGITS + 1e-6))
  // "You have $231.50" is rounded, so typing just that is all of it.
  const all = units > g.from.free && Number(s.text) <= Number(mostOf(g).toFixed(g.places))
  const gives = all ? g.from.free : units
  return gives > 0n ? { gives } : {}
}

/** About what it's worth, in their money, before anybody was asked. */
export function worthOf(s: Sum, g: Ground): number | undefined {
  // A part of what they have is worked out from that, and never from how it's written.
  if (s.unit === MONEY && !(s.part !== undefined && (s.part === 'max' || 'parts' in g.quick)))
    return Number(s.text) || 0
  const { gives, gets } = saysOf(s, g)
  const one = each(gets === undefined ? g.from : (g.other ?? g.from), g)
  return one && count(gets ?? gives ?? 0n) * one
}
/** More than they have. What somebody said it costs counts, and until then about what it should. */
export function isOver(s: Sum, g: Ground, costs?: bigint): boolean {
  const { gives, gets } = saysOf(s, g)
  if (gives !== undefined) return gives > g.from.free
  if (gets === undefined) return false
  if (costs !== undefined) return costs > g.from.free
  return (worthOf(s, g) ?? 0) > mostOf(g) * 1.005
}

/** The same amount, written in another unit. `real`: how much that is, where somebody has said. */
function inUnit(s: Sum, unit: string, g: Ground, real?: number): string {
  const p = coinIn(unit, g)
  if (s.part === 'max' && unit === g.from.id) return fromUnits(g.from.free)
  const one = p && each(p, g)
  const n = real ?? (unit === MONEY ? worthOf(s, g) : one && (worthOf(s, g) ?? 0) / one)
  if (!n) return ''
  if (unit === MONEY) return inMoney(n, g)
  // A quarter of very little is written as what it is, too: three digits that count.
  return cut(n, Math.min(DIGITS, Math.max(digitsAt(p?.usd), 2 - Math.floor(Math.log10(n)))))
}
/** What the field shows. All they have follows what they have. */
export const textOf = (s: Sum, g: Ground) => (s.part === 'max' ? inUnit(s, s.unit, g) : s.text)

export interface Quick {
  /** For the button: an amount in what they type in, or a part of a hundred. */
  text: string
  part: boolean
  off: boolean
  on: boolean
}
/** The three buttons beside Max. `any`: with nothing in the wallet every amount can still be looked at. */
export function quickOf(s: Sum, g: Ground, any = false): Quick[] {
  const { quick } = g
  if ('parts' in quick)
    return quick.parts.map((of, k) => ({
      ...{ text: `${of}`, part: true, off: g.from.free * BigInt(of) < 100n, on: s.part === k },
    }))
  return quick.dollars.map((_, k) => {
    const text = quickText(s.unit, k, g)
    const at = { text, unit: s.unit }
    return {
      ...{ text, part: false, off: !text || (!any && isOver(at, g)) },
      on: s.part !== 'max' && !!text && Number(s.text) === Number(text),
    }
  })
}
function quickText(unit: string, k: number, g: Ground): string {
  const dollars = 'dollars' in g.quick ? g.quick.dollars : []
  if (unit === MONEY && g.rate === 1) return `${dollars[k]}`
  const one = unit === MONEY ? 1 / g.rate : coinIn(unit, g)?.usd
  return one ? cut(rounds(dollars.map((of) => of / one))[k] ?? 0, unit === MONEY ? g.places : DIGITS) : ''
}

export function press(s: Sum, which: number | 'max', g: Ground): Sum {
  const next: Sum = { text: '', unit: s.unit, part: which }
  if (which !== 'max' && 'dollars' in g.quick) return { ...next, text: quickText(s.unit, which, g) }
  return { ...next, text: inUnit(next, s.unit, g) }
}
/** It opens on the smallest one, in the coin that leaves. In their money, when that's dollars or nobody can say better. */
export function first(g: Ground, dollar: string, all = false): Sum {
  const unit = g.from.id !== dollar && g.other?.id === g.from.id ? g.from.id : MONEY
  const none: Sum = { text: '', unit }
  if (unit === MONEY && !each(g.from, g)) return none
  const smallest = press(none, 0, g)
  return g.from.free > 0n && (all || isOver(smallest, g)) ? press(none, 'max', g) : smallest
}

/** In the other unit. `real`: what that came to when somebody was asked. */
export function turned(s: Sum, g: Ground, real?: number): Sum {
  const unit = s.unit === MONEY ? g.other?.id : MONEY
  if (!unit) return s
  const was: Written = { text: s.text, unit: s.unit, part: s.part }
  if (s.was?.unit === unit) return { ...s.was, was }
  // A part of what they have is that part in any unit. An amount in dollars isn't one of the coin's round numbers.
  const part = s.part === 'max' || 'parts' in g.quick ? s.part : undefined
  return { text: inUnit(s, unit, g, s.part === 'max' ? undefined : real), unit, part, was }
}

/** What was typed. No more digits after the point than what it's in has. */
export function typed(s: Sum, value: string, g: Ground): Sum {
  const [whole = '', part] = value.split('.')
  const most = s.unit === MONEY ? g.places : DIGITS
  return { unit: s.unit, text: part === undefined || !most ? whole : `${whole}.${part.slice(0, most)}` }
}

/** Another coin pays, or it goes the other way now. What they wrote themselves keeps its worth, the rest starts anew. */
export function moved(s: Sum, before: Ground, now: Ground, dollar: string): Sum {
  const start = first(now, dollar)
  if (s.part === 'max' && before.from.id !== now.from.id) return press(start, 'max', now)
  if (s.part !== undefined || !s.text) return start
  const same =
    s.unit !== MONEY && s.unit === now.other?.id && before.from.id !== s.unit && now.from.id !== s.unit
  if (same) return { text: s.text, unit: s.unit }
  const unit = s.unit === MONEY || !coinIn(s.unit, now) ? MONEY : s.unit
  if (unit !== MONEY) return { text: s.text, unit }
  const n = worthOf(s, before)
  return n && each(now.from, now) ? { text: inMoney(n, now), unit: MONEY } : start
}

/** Exactly this much of the coin that leaves, said in the unit they're in. */
export function filled(s: Sum, units: bigint, g: Ground): Sum {
  const one = each(g.from, g)
  if (s.unit === g.from.id || !one) return { text: fromUnits(units), unit: g.from.id }
  return { text: inMoney(count(units) * one, g), unit: MONEY }
}
export const unitsOf = (n: number): bigint => toUnits(cut(n, DIGITS))
