/**
 * What CSS works out, for a screen that has none: which rules an element fits, which of them wins, what it takes over
 * from what it stands in, and what a phone needs to be told to draw that.
 */
import LOOK from './look.gen.json' with { type: 'json' }
import type { Tears } from './torn.tsx'
import { type Around, color, length, named, type Screen, tall, within, words } from './values.ts'

interface Test {
  tag?: string
  cls?: string[]
  attr?: string[][]
  is?: string[]
  not?: Selector[]
  /** Any one of each. */
  has?: number[][]
}
interface Selector {
  parts: Test[]
  links: string[]
}
interface Rule extends Selector {
  does: (string | number)[][]
  now?: { minh?: number; maxh?: number; minw?: number; maxw?: number }
}
const RULES = LOOK.rules as Rule[]
const ASKED = LOOK.asked as (Selector & { lead: string })[]

export type Props = Record<string, unknown>
/** An element among those beside it. */
export interface Kid {
  tag: string
  props: Props
}
/** An element on screen, and what it stands in. */
export interface Node {
  tag: string
  cls: readonly string[]
  props: Props
  /** As it was written, when something was changed on it since. Its place among the others goes by that. */
  written?: Props | undefined
  up: Node | undefined
  kids: readonly Kid[]
  /** Where the component of ours stands that it came through. */
  through?: number | undefined
  /** Being pressed, or typed in. */
  is: ReadonlySet<string>
  /** What of `:has()` stands inside. The same set for as long as the element is there. */
  found: Set<number>
  drawn: Drawn
}

/** Letters take these over from what they stand in. */
export interface Letters {
  size: number
  weight: number
  color: string
  /** Of the size, unless it's in points. */
  line: number
  linePx: boolean
  spacing: number
  align: 'start' | 'end' | 'center' | 'left' | 'right'
  /** Which side a line starts from. */
  way: 'ltr' | 'rtl'
  /** What's written says by itself which way it's read. Where it stands stays as it is. */
  own: boolean
  oneLine: boolean
  cut: boolean
  under: 'none' | 'underline' | 'line-through'
  /** The colour of that line, when it isn't the letters' own. */
  underIn: string | undefined
  /** No more lines than this. */
  most: number | undefined
  /** Its lines come out about as long as each other, or at least no word is left alone on the last one. */
  even: false | 'all' | 'last'
  /** Not for anyone looking over a shoulder: a dot for each letter. */
  dots: boolean
  /** What it stands in is hidden and has no box of its own, so it has to hide itself. */
  unseen?: boolean
}
/** How what stands in it is laid out. */
export interface Lay {
  is: 'block' | 'line' | 'flex' | 'grid' | 'contents' | 'none'
  /** It sits in a line of words, and is as wide as what's in it. */
  inline: boolean
  row: boolean
  /** What stands beside each other, or how many under each other before the next column starts. */
  cols?: Track[]
  rows?: number
  /** Everything in it is in one line, each as wide as this. */
  each?: Track
  gap: [row: number, column: number]
  /** Where the ones beside each other stand from top to bottom. */
  items?: string
  /** Its lines are numbered. */
  counts?: boolean
}
/** How wide a column is: so many points, a share of what's left, or as wide as what's in it. */
/** `least`: a share that's never narrower than this. */
export type Track = { px: number } | { part: number } | { share: number; least?: number } | 'auto'
export interface Drawn {
  /** For the box, in the phone's own words. */
  box: Props
  letters: Letters
  lay: Lay
  vars: Readonly<Record<string, string>>
  /** For shapes. */
  ink: Props
  /** What `phone.css` says about how it moves. */
  moves?: string | undefined
  scrolls?: 'x' | 'y' | undefined
  /** Stays in sight at the bottom, whatever scrolls behind it. */
  stuck: boolean
  /** Stays in sight this far under the top, once the page has brought it there. */
  stays?: number | undefined
  /** Over the ones before it, in the same place. */
  over: boolean
  whole: boolean
  /** The column it's in, when it says so, and how many it takes. */
  col?: number | undefined
  wide?: number | undefined
  /** It stands beside a few lines at once. */
  tall: boolean
  /** For a drawing: how much of it is seen where, as the look says it. */
  fades?: string | undefined
  /** It's paper, torn at these ends. */
  tears?: Tears | undefined
  /** Among the others, when it isn't where it's written. */
  order: number
  /** What the look writes in it: some words, or the next number. */
  writes?: string | undefined
  /** Lengths inside go by its own size. */
  holds: boolean
  /** Points that go with a part of what it stands in. A phone can't add those up, so it's done once it's laid out. */
  more?: { width?: number; height?: number } | undefined
  /** A finger on it is its own, so the page under it doesn't scroll. */
  mine: boolean
  /** It asked what stands inside it, so it's worked out again when that changes. */
  asks: boolean
}

/* ---- Which rules an element fits ---- */

const SVG = new Set(['svg', 'path', 'circle', 'g', 'rect', 'line', 'defs', 'polyline', 'ellipse'])
export const split = (c: unknown): readonly string[] =>
  typeof c === 'string' && c ? c.split(/\s+/).filter(Boolean) : NONE
const NONE: readonly string[] = []

/** Set while an element is worked out: it asked about something that can change by itself. */
let asks = false
/** The one being typed in. */
let typing: Node | undefined
export const typeIn = (n: Node | undefined) => {
  typing = n
}
export const isTyping = () => !!typing

const NOBODY: readonly Kid[] = []
/** Written down once for all of them: in a list of a thousand, looking for each among the others takes minutes. */
const places = new WeakMap<readonly Kid[], Map<Props, number>>()
function placesOf(all: readonly Kid[]) {
  let is = places.get(all)
  if (!is) {
    is = new Map(all.map((k, i) => [k.props, i]))
    places.set(all, is)
  }
  return is
}
/**
 * Where it stands among the others. One that came through a component of ours has other props than the component was
 * given, so then it's where that component is.
 */
export const place = (n: Node): number => {
  const all = n.up?.kids ?? NOBODY
  const same = placesOf(all).get(n.written ?? n.props)
  if (same !== undefined) return same
  if (n.through !== undefined) return n.through
  const { className } = n.props
  return className ? all.findIndex((k) => k.props.className === className) : -1
}
const beside = (n: Node, by: number): Node | undefined => {
  const i = place(n)
  const k = i < 0 ? undefined : n.up?.kids[i + by]
  // What a component beside it draws isn't known here. In a list it's nearly always another of the same.
  return k && n.up && stand(k.tag ? k : { ...k, tag: n.tag }, n.up)
}
/** One we only look at, to compare. */
export const stand = (k: Kid, up: Node): Node => ({
  ...{ tag: k.tag, cls: split(k.props.className), props: k.props, up, kids: [] },
  ...{ is: NOTHING, found: new Set<number>(), drawn: up.drawn },
})
const NOTHING: ReadonlySet<string> = new Set()

/** A fragment, or `Together`, which is one with loose words in it. */
const isOpen = (is: { type?: unknown } | undefined | null) =>
  is?.type === FRAGMENT || !!(is?.type as { open?: true } | undefined)?.open
/** Words count too, and so does a nought. A fragment is only what's in it. */
const holds = (c: unknown): boolean => {
  if (Array.isArray(c)) return c.some(holds)
  const is = c as { type?: unknown; props?: Props } | undefined | null
  if (isOpen(is)) return holds(is?.props?.children)
  return c !== undefined && c !== null && c !== '' && typeof c !== 'boolean'
}
const FRAGMENT = Symbol.for('react.fragment')

function are(n: Node, is: string): boolean {
  switch (is) {
    case 'disabled':
      return !!n.props.disabled
    case 'enabled':
      return !n.props.disabled
    case 'checked':
      return !!n.props.checked
    case 'empty':
      return !holds(n.props.children)
    case 'root':
      return !n.up
    case 'first-child':
      return place(n) === 0
    case 'last-child':
      return !!n.up && place(n) === n.up.kids.length - 1
    case 'only-child':
      return n.up?.kids.length === 1
    case 'only-of-type':
      return !!n.up && n.up.kids.filter((k) => k.tag === n.tag).length === 1
    case 'first-of-type':
      return !!n.up && n.up.kids.findIndex((k) => k.tag === n.tag) === place(n)
    case 'last-of-type':
      return !!n.up && n.up.kids.findLastIndex((k) => k.tag === n.tag) === place(n)
    case 'placeholder-shown':
      return n.props.placeholder !== undefined && !n.props.value
    case 'focus':
      asks = true
      return typing?.found === n.found
    case 'focus-within':
      asks = true
      for (let t = typing; t; t = t.up) if (t.found === n.found) return true
      return false
    default: {
      const nth = /^nth-(child|of-type)\((\d+)\)$/.exec(is)
      if (!nth) return n.is.has(is)
      const at = place(n)
      const before =
        nth[1] === 'child' ? at : (n.up?.kids.slice(0, at).filter((k) => k.tag === n.tag).length ?? 0)
      return at >= 0 && before === Number(nth[2]) - 1
    }
  }
}
function fits(n: Node, t: Test): boolean {
  if (t.tag && t.tag !== n.tag) return false
  if (t.cls && !t.cls.every((c) => n.cls.includes(c))) return false
  if (
    t.attr &&
    !t.attr.every(([name = '', value]) => {
      const has = n.props[name]
      // React leaves these out of a page, and so do we.
      if (has === undefined || has === null || (has === false && !name.startsWith('aria-'))) return false
      return value === undefined || `${has}` === value || (value === 'true' && has === true)
    })
  )
    return false
  if (t.is && !t.is.every((i) => are(n, i))) return false
  if (t.not?.some((s) => reaches(n, s))) return false
  return !t.has || t.has.every((any) => any.some((i) => has(n, i)))
}
function has(n: Node, i: number): boolean {
  const { lead } = ASKED[i] as (typeof ASKED)[number]
  if (lead === '+' || lead === '~') {
    const next = beside(n, 1)
    return !!next && reaches(next, ASKED[i] as Selector)
  }
  asks = true
  return n.found.has(i) || written(n).has(i)
}
/** What's written straight into an element is known before any of it is drawn, so it's drawn right the first time. */
const seenIn = new WeakMap<Props, Set<number>>()
function written(n: Node): Set<number> {
  let is = seenIn.get(n.props)
  if (is) return is
  is = new Set()
  seenIn.set(n.props, is)
  const look = (up: Node) => {
    for (const k of up.kids) {
      // What a component of ours draws, only it knows, unless it was said.
      if (!k.tag) continue
      const one = { ...stand(k, up), kids: inside(k.props.children) }
      for (const [end, i] of answers(one)) {
        let far = 1
        for (let u = end.up; u; u = u.up, far++)
          if (u.props === n.props) {
            if (far === 1 || ASKED[i]?.lead === ' ') is.add(i)
            break
          }
      }
      look(one)
    }
  }
  look({ ...n, kids: inside(n.props.children) })
  return is
}
/**
 * A component that always draws the same first element. A page that makes room for it is drawn right at once then,
 * and doesn't open without it and jump.
 */
const known = new Map<unknown, Kid>()
export const drawsAs = (component: unknown, tag: string, className: string) =>
  void known.set(component, { tag, props: { className } })
const inside = (c: unknown): Kid[] => {
  if (Array.isArray(c)) return c.flatMap(inside)
  const is = c as { type?: { tag?: string; open?: true } | symbol; props?: Props } | undefined | null
  if (!is?.props) return []
  if (isOpen(is)) return inside(is.props.children)
  const says = known.get(is.type)
  if (says) return [says]
  return [{ tag: (is.type as { tag?: string }).tag ?? '', props: is.props }]
}
function reaches(n: Node, s: Selector, at = 0): boolean {
  return ends(n, s, at) !== undefined
}
/** Where the far end of it was found. */
function ends(n: Node, s: Selector, at: number): Node | undefined {
  const part = s.parts[at]
  if (!part || !fits(n, part)) return undefined
  const link = s.links[at]
  if (!link) return n
  if (link === '>') return n.up && ends(n.up, s, at + 1)
  if (link === ' ') {
    for (let u = n.up; u; u = u.up) {
      const e = ends(u, s, at + 1)
      if (e) return e
    }
    return undefined
  }
  for (let by = -1; ; by--) {
    const b = beside(n, by)
    if (!b) return undefined
    const e = ends(b, s, at + 1)
    if (e || link === '+') return e
  }
}

const key = (t: Test | undefined) => (t?.cls?.[0] ? `.${t.cls[0]}` : (t?.tag ?? '*'))
/** What stands over an element, by tags and classes alone, and which rules can fit something there. */
interface Under {
  has: ReadonlySet<string>
  /** The same place always is the same one, so what was found out there counts for the next that's drawn there. */
  deeper: Map<string, Under>
  can: Map<object, Map<string, number[]>>
}
const under = (has: ReadonlySet<string>): Under => ({ has, deeper: new Map(), can: new Map() })
const TOP = under(new Set())
const unders = new WeakMap<object, Under>()
const namesOf = (n: Node) => (n.cls.length ? `${n.tag}.${n.cls.join('.')}` : n.tag)
function underOf(up: Node | undefined): Under {
  if (!up) return TOP
  let is = unders.get(up)
  if (is) return is
  const over = underOf(up.up)
  const name = namesOf(up)
  is = over.deeper.get(name)
  if (!is) {
    is = under(new Set([...over.has, up.tag, ...up.cls.map((c) => `.${c}`)]))
    over.deeper.set(name, is)
  }
  unders.set(up, is)
  return is
}
/** Which tags and classes have to stand over it somewhere. What stands beside it has the same ones over it. */
const needs = (s: Selector): string[] =>
  s.parts.flatMap((p, i) => {
    const link = i ? s.links[i - 1] : undefined
    return link === ' ' || link === '>'
      ? [...(p.tag ? [p.tag] : []), ...(p.cls ?? []).map((c) => `.${c}`)]
      : []
  })
/**
 * The rules worth trying on an element. Nearly all of them fail because something they name isn't over it anywhere, and
 * finding that out one by one, each up through the whole page, took most of the time a page needed.
 */
function shelves<T extends Selector>(all: readonly T[]) {
  const by = new Map<string, number[]>()
  const need = all.map(needs)
  all.forEach((s, i) => {
    const k = key(s.parts[0])
    by.set(k, [...(by.get(k) ?? []), i])
  })
  return (n: Node): readonly number[] => {
    const at = underOf(n.up)
    const can = at.can.get(by) ?? new Map<string, number[]>()
    at.can.set(by, can)
    const name = namesOf(n)
    let is = can.get(name)
    if (!is) {
      is = [by.get('*'), by.get(n.tag), ...n.cls.map((c) => by.get(`.${c}`))]
        .flatMap((x) => x ?? [])
        .filter((i) => (need[i] as string[]).every((c) => at.has.has(c)))
        .sort((a, b) => a - b)
      can.set(name, is)
    }
    return is
  }
}
const rulesOf = shelves(RULES)
/** Which elements the look adds something to, by the first thing it says about them. */
const EXTRA = { '::before': new Set<string>(), '::after': new Set<string>() }
for (const { parts } of RULES) {
  const tag = parts[0]?.tag as keyof typeof EXTRA | undefined
  if (tag && tag in EXTRA) EXTRA[tag].add(key(parts[1]))
}
export const hasExtra = (n: Node, tag: keyof typeof EXTRA) =>
  EXTRA[tag].has(n.tag) || n.cls.some((c) => EXTRA[tag].has(`.${c}`))
const askedOf = shelves(ASKED)

/** What rules ask about that this is the last part of, and where the first part of that stands. */
function answers(n: Node): [Node, number][] {
  return askedOf(n).flatMap((i) => {
    const a = ASKED[i] as (typeof ASKED)[number]
    const end = a.lead === ' ' || a.lead === '>' ? ends(n, a, 0) : undefined
    return end ? [[end, i] as [Node, number]] : []
  })
}

/** Tells those above it that it's there, when a rule asks. Gives back how to take that away. */
export function tell(n: Node): (() => void) | undefined {
  const told: [Set<number>, number][] = []
  for (const [end, i] of answers(n))
    for (let u = end.up; u; u = u.up) {
      told.push([u.found, i])
      if (ASKED[i]?.lead === '>') break
    }
  if (!told.length) return undefined
  // Two of the same can stand in one place, so each is counted.
  for (const [found, i] of told) count(found, i, 1)
  return () => {
    for (const [found, i] of told) count(found, i, -1)
  }
}
const counts = new WeakMap<Set<number>, Map<number, number>>()
function count(found: Set<number>, i: number, by: number) {
  const of = counts.get(found) ?? new Map<number, number>()
  counts.set(found, of)
  const now = (of.get(i) ?? 0) + by
  of.set(i, now)
  if (now > 0) found.add(i)
  else found.delete(i)
}

/* ---- What they say, in the phone's own words ---- */

const INLINE = new Set(['span', 'b', 'i', 'u', 'small', 'bdi', 'a', 'label', 'em', 'strong', 'code'])
const PIECE = new Set(['button', 'input', 'textarea', 'select'])
export const FIRST: Letters = {
  ...{ size: 16, weight: 500, color: '#000', line: 1.4, linePx: false, spacing: 0 },
  ...{
    align: 'start',
    way: 'ltr',
    own: false,
    oneLine: false,
    cut: false,
    under: 'none',
    underIn: undefined,
    most: undefined,
    even: false,
    dots: false,
  },
}
/** The side its lines end on. Left and right are the only two that don't turn with the page. */
export const isAtEnd = ({ align, way }: Letters) =>
  align === 'end' || align === (way === 'rtl' ? 'left' : 'right')
/** The first letter that's read one way only says which way all of it is. */
const FIRST_LETTER = /([\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc])|[A-Za-z\u00c0-\u058f]/
const wayOf = (dir: unknown, from: Letters, says: unknown): Letters['way'] => {
  if (dir === 'ltr' || dir === 'rtl') return dir
  if (dir !== 'auto') return from.way
  const first = typeof says === 'string' ? FIRST_LETTER.exec(says) : undefined
  return first?.[1] ? 'rtl' : 'ltr'
}
/** What stands beside or under each other, on the axis it goes along and the one across. */
const ALONG: Record<string, string> = {
  start: 'flex-start',
  end: 'flex-end',
  center: 'center',
  'flex-start': 'flex-start',
  'flex-end': 'flex-end',
  stretch: 'stretch',
  baseline: 'baseline',
  'space-between': 'space-between',
  'space-around': 'space-around',
  'space-evenly': 'space-evenly',
  auto: 'auto',
}
const SIDES = ['Top', 'End', 'Bottom', 'Start'] as const
const EDGES: Record<string, readonly string[]> = {
  '': SIDES,
  '-block': ['Top', 'Bottom'],
  '-inline': ['Start', 'End'],
  '-top': ['Top'],
  '-bottom': ['Bottom'],
  '-block-start': ['Top'],
  '-block-end': ['Bottom'],
  '-inline-start': ['Start'],
  '-inline-end': ['End'],
  '-left': ['Left'],
  '-right': ['Right'],
}
const PLACE: Record<string, string> = {
  ...{ top: 'top', bottom: 'bottom', left: 'left', right: 'right' },
  ...{ 'inset-inline-start': 'start', 'inset-inline-end': 'end' },
  ...{ 'inset-block-start': 'top', 'inset-block-end': 'bottom' },
}
const SIZE: Record<string, string> = {
  ...{ width: 'width', height: 'height', 'min-width': 'minWidth', 'max-width': 'maxWidth' },
  ...{ 'min-height': 'minHeight', 'max-height': 'maxHeight', 'flex-basis': 'flexBasis' },
}

/** `minmax(0, 1fr)`, `auto`, `48px`. */
function tracks(v: string, a: Around): Track[] {
  return words(v).flatMap((w): Track[] => {
    const many = /^repeat\((\d+),\s*(.*)\)$/.exec(w)
    if (many) return Array.from({ length: Number(many[1]) }, () => tracks(many[2] ?? '', a)).flat()
    const most = /^minmax\((.*)\)$/.exec(w)
    if (most) {
      const [from = '', to = 'auto'] = words(most[1] ?? '', ',')
      const least = length(from, a)?.px
      return tracks(to, a).map((t) => (least && t !== 'auto' && 'share' in t ? { ...t, least } : t))
    }
    if (/fr$/.test(w)) return [{ share: Number.parseFloat(w) }]
    const l = /^(auto|min-content|max-content)$/.test(w) ? undefined : length(w, a)
    return [!l ? 'auto' : l.part ? { part: l.part } : { px: l.px }]
  })
}

type Lengths = number | `${number}%` | 'auto' | undefined
const camel = (s: string) => s.replace(/-(\w)/g, (_, c: string) => c.toUpperCase())

/** `up` is left out for the page itself. */
/** `translate(4px, 50%) scale(0.9)`, as a phone wants it. */
export const turnsOf = (v: string, len: (v: string) => number | string | undefined): object[] =>
  [
    ...v.matchAll(/(translate[XY]?|rotate|scale[XY]?)\(((?:[^()]|\([^()]*(?:\([^()]*\)[^()]*)*\))*)\)/g),
  ].flatMap(([, how = '', by = '']): object[] => {
    if (how === 'translate') {
      const [x = '0', y = '0'] = words(by, ',')
      return [{ translateX: len(x) ?? 0 }, { translateY: len(y) ?? 0 }]
    }
    return [{ [how]: /^t/.test(how) ? (len(by) ?? 0) : /^r/.test(how) ? by : Number(by) }]
  })
/**
 * What an element is moved or shaded by, straight from its own code. Nothing when the look has a say in it too, or when
 * it isn't in plain points and parts: then it's drawn again as a whole.
 */
export function straightTo(box: Drawn['box'], name: string, to: string): Props | undefined {
  if (name === 'opacity') return typeof box.opacity === 'number' ? { opacity: Number(to) } : undefined
  if (name !== 'transform' || !Array.isArray(box.transform)) return
  let plain = true
  const transform = turnsOf(to, (v) => {
    const [, n, unit] = /^(-?[\d.]+)(px|%|)$/.exec(v.trim()) ?? []
    plain &&= n !== undefined
    return unit === '%' ? `${n}%` : Number(n)
  })
  return plain && transform.length === box.transform.length ? { transform } : undefined
}

export function draw(n: Omit<Node, 'drawn'>, screen: Screen): Drawn {
  const was = asks
  asks = false
  const over = n.up?.drawn
  const self = n as Node
  const mine: (readonly [string, string])[] = []
  const loud: (readonly [string, string])[] = []
  for (const i of rulesOf(self)) {
    const r = RULES[i] as Rule
    const { now } = r
    if (
      now &&
      ((now.minh !== undefined && tall(screen) < now.minh) ||
        (now.maxh !== undefined && tall(screen) > now.maxh) ||
        (now.minw !== undefined && screen.w < now.minw) ||
        (now.maxw !== undefined && screen.w > now.maxw))
    )
      continue
    if (!reaches(self, r)) continue
    for (const [p, v, important] of r.does) (important ? loud : mine).push([`${p}`, `${v}`])
  }
  const style = n.props.style as Record<string, string | number | undefined> | undefined
  for (const [p, v] of Object.entries(style ?? {}))
    if (v !== undefined)
      mine.push([
        p.startsWith('--') ? p : p.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`),
        typeof v === 'number' && !p.startsWith('--') && !/opacity|flex|zIndex|lineHeight|fontWeight/.test(p)
          ? `${v}px`
          : `${v}`,
      ])
  const all = [...mine, ...loud]

  // Names first, whatever the order: anything after them may use them.
  let vars = over?.vars ?? {}
  if (all.some(([p]) => p.startsWith('--'))) {
    const more: Record<string, string> = { ...vars }
    for (const [p, v] of all) if (p.startsWith('--')) more[p] = v
    vars = more
  }
  const from = over?.letters ?? FIRST
  const letters: Letters = { ...from, own: false, way: wayOf(n.props.dir, from, n.props.children) }
  const a: Around = {
    ...{ screen, vars, em: from.size, color: from.color },
    line: from.linePx ? from.line : from.line * from.size,
  }

  const tag = n.tag
  const lay: Lay = {
    is: INLINE.has(tag) ? 'line' : 'block',
    inline: INLINE.has(tag) || PIECE.has(tag),
    row: false,
    gap: [0, 0],
  }
  // What a tag means by itself.
  if (tag === 'b' || tag === 'strong') letters.weight = 600
  if (tag === 'small') letters.size = from.size * 0.8
  if (tag === 'i' || tag === 'em') Object.assign(letters, { under: from.under, underIn: from.underIn })
  if (tag === 'button') letters.align = 'center'
  // `u` has no line: the typeface's own file asks for one a third as thick as its letters, and a phone draws just that.
  letters.cut = false
  letters.most = undefined

  const box: Props = {}
  const ink: Props = {}
  const across: Partial<Record<'items' | 'self' | 'beside' | 'content' | 'justify' | 'place', string>> = {}
  const line: Record<string, string> = {}
  let moves: string | undefined
  let scrolls: 'x' | 'y' | undefined
  let stuck = false
  let isOver = false
  let whole = false
  let wide = false
  let col: number | undefined
  let takes: number | undefined
  let down = false
  let order = 0
  let writes: string | undefined
  let holds = false
  let fades: string | undefined
  let tears: Tears | undefined
  let more: Drawn['more']
  let mineOnly = false
  const turns: Record<string, unknown[]> = {}

  const say = (v: string) => named(v, vars)
  const len = (v: string): Lengths => {
    if (v === 'auto') return 'auto'
    const is = length(v, a)
    if (!is) return undefined
    if (!is.part) return is.px
    if (is.px && __DEV__) console.warn(`Points and a part of something at once: ${n.cls.join('.')} ${v}`)
    return `${is.part}%`
  }
  /** Points and a part of something at once, which a phone can't add up. But room on that side comes to the same. */
  const both = (v: string) => {
    const is = v === 'auto' ? undefined : length(v, a)
    return is?.px && is.part ? is : undefined
  }

  // Letters before boxes: `em` is their size.
  for (const [p, raw] of all) {
    if (p !== 'font-size') continue
    const v = say(raw)
    const l = v && v !== 'inherit' ? length(v, a) : undefined
    if (l) letters.size = l.part ? (from.size * l.part) / 100 : l.px
    else if (v === 'inherit') letters.size = from.size
  }
  a.em = letters.size
  for (const [p, raw] of all) {
    if (p !== 'color') continue
    const v = say(raw)
    if (v === 'inherit') letters.color = from.color
    else if (v) letters.color = color(v, a) ?? letters.color
  }
  a.color = letters.color

  for (const [p, raw] of all) {
    if (p.startsWith('--') || p === 'font-size' || p === 'color') continue
    const v = say(raw)
    if (v === undefined) continue
    const edge = /^(margin|padding)(.*)$/.exec(p)
    if (edge) {
      const sides = EDGES[edge[2] ?? ''] ?? []
      const parts = words(v).map(len)
      sides.forEach((side, i) => {
        const at =
          parts.length === 1
            ? 0
            : sides.length < 4
              ? i
              : parts.length === 2
                ? i % 2
                : i === 3 && parts.length === 3
                  ? 1
                  : i
        if (parts[at] !== undefined) box[`${edge[1]}${side}`] = parts[at]
      })
      continue
    }
    if (p in PLACE) {
      const side = PLACE[p] as string
      const b = both(v)
      box[side] = b ? `${b.part}%` : len(v)
      if (b) box[`margin${side[0]?.toUpperCase()}${side.slice(1)}`] = b.px
      continue
    }
    if (p in SIZE) {
      const least = /^min\(([\d.]+(?:%|px)),\s*([\d.]+(?:%|px))\)$/.exec(v)
      if (p === 'width' && least) {
        const part = least.find((x, i) => i && x.endsWith('%'))
        const most = least.find((x, i) => i && x.endsWith('px'))
        Object.assign(box, { width: part, maxWidth: Number.parseFloat(most as string) })
        continue
      }
      // All of it and what its margins take back: that's what filling it means.
      if (p === 'width' && both(v)?.part === 100) {
        delete box.width
        wide = true
        whole = false
        continue
      }
      if (/^(fit|min|max)-content$/.test(v)) {
        delete box[SIZE[p] as string]
        if (p === 'width') whole = true
        continue
      }
      const sum = p === 'width' || p === 'height' ? both(v) : undefined
      if (sum) {
        box[p] = `${sum.part}%`
        more = { ...more, [p]: sum.px }
        continue
      }
      const l = v === 'none' ? undefined : len(v)
      if (l === undefined || (p === 'width' && l === 'auto')) delete box[SIZE[p] as string]
      else box[SIZE[p] as string] = l
      if (p === 'width') whole = wide = false
      continue
    }
    switch (p) {
      case 'display':
        lay.inline = /^inline/.test(v)
        lay.is = /flex$/.test(v)
          ? 'flex'
          : /grid$/.test(v)
            ? 'grid'
            : v === 'none' || v === 'contents'
              ? v
              : v === 'inline'
                ? 'line'
                : 'block'
        break
      case 'position':
        stuck = v === 'sticky'
        // Whatever stands still on the screen is drawn over the page, and that's as large as the screen.
        if (!stuck) box.position = v === 'fixed' ? 'absolute' : v
        else delete box.position
        break
      case 'inset':
        for (const [i, side] of (['top', 'end', 'bottom', 'start'] as const).entries()) {
          const parts = words(v)
          box[side] = len(parts[i] ?? parts[i - 2] ?? parts[0] ?? '')
        }
        break
      case 'inset-inline':
      case 'inset-block': {
        const [from = '', to = from] = words(v)
        const [first, last] = p === 'inset-block' ? (['top', 'bottom'] as const) : (['start', 'end'] as const)
        box[first] = len(from)
        box[last] = len(to)
        break
      }
      case 'overflow':
      case 'overflow-y':
      case 'overflow-x': {
        const [x = 'visible', y = x] = p === 'overflow' ? words(v) : p === 'overflow-x' ? [v, ''] : ['', v]
        if (/auto|scroll/.test(y)) scrolls = 'y'
        else if (/auto|scroll/.test(x)) scrolls = 'x'
        else if (p === 'overflow' || scrolls === (y ? 'y' : 'x')) scrolls = undefined
        if (p === 'overflow') box.overflow = /visible/.test(v) ? 'visible' : 'hidden'
        break
      }
      case 'flex': {
        const parts = v === 'none' ? ['0', '0', 'auto'] : v === 'auto' ? ['1', '1', 'auto'] : words(v)
        const [grow = '0', shrink = '1', basis = parts.length === 1 ? '0px' : 'auto'] = parts
        Object.assign(box, { flexGrow: Number(grow), flexShrink: Number(shrink) })
        // The least it can do with: as much as is left, on a phone.
        const sum = /%/.test(basis) ? both(basis) : undefined
        // A part less the gap beside it. It grows into what's left of that by itself.
        box.flexBasis = sum
          ? `${sum.part + (sum.px * 100) / screen.w}%`
          : basis === 'min-content'
            ? 0
            : /content/.test(basis)
              ? 'auto'
              : len(basis)
        break
      }
      case 'flex-grow':
      case 'flex-shrink':
        box[camel(p)] = Number(v)
        break
      case 'flex-direction':
        line.direction = v
        break
      case 'flex-wrap':
        box.flexWrap = v
        break
      case 'gap':
      case 'row-gap':
      case 'column-gap': {
        const [r = 0, c = r] = words(v).map((x) => Number(len(x)) || 0)
        if (p !== 'column-gap') lay.gap[0] = r
        if (p !== 'row-gap') lay.gap[1] = p === 'gap' ? c : r
        break
      }
      case 'grid-template-columns': {
        const all = v === 'none' ? [] : tracks(v, a)
        if (all.length > 1) lay.cols = all
        else delete lay.cols
        break
      }
      case 'grid-auto-columns':
        line.each = v
        break
      case 'grid-template-rows':
        // Only for a list that's read down one side and then the other.
        line.rows = /^repeat\((\d+)/.exec(v)?.[1] ?? ''
        break
      case 'grid-auto-flow':
        line.flow = v
        break
      case 'grid-area':
        isOver = v.replace(/\s/g, '') === '1/1'
        break
      case 'grid-column': {
        whole = whole || /-1$/.test(v)
        if (/-1$/.test(v)) box.spans = true
        const [from = '', to = ''] = v.split('/').map((x) => x.trim())
        const span = /^span (\d+)$/.exec(to || from)
        col = /^\d+$/.test(from) && !/-1$/.test(v) ? Number(from) : undefined
        takes = span ? Number(span[1]) : /^\d+$/.test(to) && col ? Number(to) - col : undefined
        break
      }
      case 'grid-row':
        down = /^\d+ \/ (?:span )?([2-9])$/.test(v)
        break
      case 'order':
        order = Number(v)
        break
      case 'mask':
      case 'mask-image':
        fades = v === 'none' ? undefined : v
        break
      case 'container-type':
        holds = v !== 'normal'
        break
      case 'content':
        writes = v
        break
      case 'touch-action':
        mineOnly = v === 'none'
        break
      case 'zoom':
        turns.zoom = [{ scale: Number(v) }]
        break
      case 'transform-origin':
        box.transformOrigin = v
        break
      case 'text-anchor':
        ink.textAnchor = v
        break
      case '-webkit-line-clamp':
        letters.most = Number(v) || undefined
        break
      case 'align-items':
        across.items = v
        break
      case 'justify-items':
        across.justify = v
        break
      case 'place-items':
        Object.assign(across, { items: words(v)[0], justify: words(v)[1] ?? words(v)[0] })
        break
      case 'align-content':
        across.content = v
        break
      case 'justify-content':
        across.place = v
        break
      case 'align-self':
        across.self = v
        break
      case 'justify-self':
        across.beside = v
        break
      case 'background':
      case 'background-color': {
        const plain = color(v, a)
        if (plain) Object.assign(box, { backgroundColor: plain, experimental_backgroundImage: undefined })
        else if (v === 'none')
          Object.assign(box, { backgroundColor: 'transparent', experimental_backgroundImage: undefined })
        else if (/gradient/.test(v)) {
          const [image = '', size] = words(v, '/')
          const [, only = image, at = ''] = /^(.*\))\s+([^)]+)$/s.exec(image) ?? []
          box.experimental_backgroundImage = within(only, a)
          if (size) {
            const [w = 'auto', h = 'auto', again = 'no-repeat'] = words(size)
            Object.assign(box, {
              experimental_backgroundSize: `${w} ${h}`,
              experimental_backgroundPosition: /\d/.test(at) ? at : 'center',
              experimental_backgroundRepeat: again,
            })
          }
        }
        break
      }
      case 'list-style':
        lay.counts = v === 'decimal'
        break
      case 'border-radius': {
        if (v === 'inherit') {
          for (const k in over?.box) if (/^border.*Radius$/.test(k)) box[k] = over?.box[k]
          break
        }
        const parts = words(v).map(len)
        if (parts.length === 1) box.borderRadius = parts[0]
        else {
          const [s, e = s, be = s, bs = e] = parts
          Object.assign(box, {
            borderTopStartRadius: s,
            borderTopEndRadius: e,
            borderBottomEndRadius: be,
            borderBottomStartRadius: bs,
          })
        }
        break
      }
      case 'border':
      case 'border-top':
      case 'border-bottom':
      case 'border-block-start':
      case 'border-block-end': {
        const side = p === 'border' ? '' : /top|start/.test(p) ? 'Top' : 'Bottom'
        const [w = '0', how, c] = words(v)
        box[`border${side}Width`] = Number(len(w)) || 0
        if (!side) box.borderStyle = how === 'dashed' || how === 'dotted' ? how : undefined
        if (c) box[`border${side}Color`] = color(c, a)
        break
      }
      case 'border-width':
        box.borderWidth = len(v)
        break
      case 'border-color':
        box.borderColor = color(v, a)
        break
      case 'border-top-color':
        box.borderTopColor = color(v, a)
        break
      case 'box-shadow':
        box.boxShadow = v === 'none' ? undefined : within(v, a)
        break
      case 'opacity':
        box.opacity = /%$/.test(v) ? Number.parseFloat(v) / 100 : Number(v)
        break
      case 'visibility':
        letters.unseen = v === 'hidden'
        box.opacity = letters.unseen ? 0 : 1
        break
      case 'pointer-events':
        box.pointerEvents = v
        break
      case 'z-index':
        box.zIndex = Number(v)
        break
      case 'aspect-ratio':
        box.aspectRatio = v.includes('/') ? Number(v.split('/')[0]) / Number(v.split('/')[1]) : Number(v)
        break
      case 'object-fit':
        box.objectFit = v
        break
      case 'rotate':
        turns.rotate = [{ rotate: v }]
        break
      case 'scale': {
        const [x = '1', y = x] = words(v)
        turns.scale = [{ scaleX: Number(x) }, { scaleY: Number(y) }]
        break
      }
      case 'translate': {
        const [x = '0', y = '0'] = words(v)
        turns.translate = [{ translateX: len(x) ?? 0 }, { translateY: len(y) ?? 0 }]
        break
      }
      case 'transform':
        turns.transform = turnsOf(v, len)
        break
      case 'font-weight':
        letters.weight = v === 'inherit' ? from.weight : v === 'bold' || v === 'bolder' ? 600 : Number(v)
        break
      case 'line-height': {
        if (v === 'inherit') break
        const l = length(v, a)
        if (l)
          Object.assign(
            letters,
            /^[\d.]+$/.test(v) ? { line: l.px, linePx: false } : { line: l.px, linePx: true },
          )
        break
      }
      case 'letter-spacing':
        letters.spacing = v === 'inherit' ? from.spacing : Number(len(v)) || 0
        break
      case 'text-align':
        letters.align = v === 'inherit' ? from.align : (v as Letters['align'])
        break
      case 'direction':
        letters.way = v === 'inherit' ? from.way : (v as Letters['way'])
        break
      case 'unicode-bidi':
        letters.own = v === 'plaintext'
        break
      case 'white-space':
        letters.oneLine = v === 'nowrap'
        break
      case '-webkit-text-security':
        letters.dots = v !== 'none'
        break
      case 'text-wrap':
        letters.even = v === 'balance' ? 'all' : v === 'pretty' && 'last'
        break
      case 'text-overflow':
        letters.cut = v === 'ellipsis'
        break
      case 'text-decoration':
      case 'text-decoration-line':
        letters.under = /line-through/.test(v) ? 'line-through' : /underline/.test(v) ? 'underline' : 'none'
        break
      case 'text-decoration-color':
        letters.underIn = color(v, a)
        break
      case 'mix-blend-mode':
        box.mixBlendMode = v
        break
      case 'fill':
      case 'stroke':
        ink[p] = v === 'none' ? 'none' : (color(v, a) ?? v)
        break
      case 'stroke-dasharray': {
        const all = v.split(/[\s,]+/).map(Number.parseFloat)
        ink.strokeDasharray = v === 'none' ? undefined : all.length > 1 ? all : all[0]
        break
      }
      case 'stroke-width':
      case 'stroke-dashoffset':
        ink[camel(p)] = Number.parseFloat(v)
        break
      case 'vector-effect':
      case 'stroke-linecap':
      case 'stroke-linejoin':
        ink[camel(p)] = v
        break
      case '-rn-tears':
        tears = v === 'none' ? undefined : (v as Tears)
        break
      case '-rn-moves':
        moves = v === 'none' ? undefined : v
        break
    }
  }

  // Between two sides it's as large as they leave it. A phone would count a part of it without the room inside.
  if (box.position === 'absolute') {
    if (box.width === '100%' && box.start !== undefined && box.end !== undefined) delete box.width
    if (box.height === '100%' && box.top !== undefined && box.bottom !== undefined) delete box.height
  }

  const transform = [turns.translate, turns.rotate, turns.scale, turns.zoom, turns.transform].flatMap(
    (t) => t ?? [],
  )
  if (transform.length) box.transform = transform
  if (line.flow === 'column' && line.rows) lay.rows = Number(line.rows)
  else if (line.flow === 'column') lay.each = tracks(line.each ?? 'auto', a)[0] ?? 'auto'

  // How it lays out what's in it.
  if (lay.is !== 'grid') Object.assign(lay, { cols: undefined, rows: undefined, each: undefined })
  // What stays at the top is moved along by the page itself, so that's only for what stands straight in one.
  let stays: number | undefined
  if (stuck && box.bottom === undefined) {
    stuck = false
    // As far as two deep: further in, nobody hears when what's before it changes.
    if ([n.up, n.up?.up].some((u) => u?.drawn.scrolls === 'y' && u.cls.includes('sc')))
      stays = typeof box.top === 'number' ? box.top : 0
    delete box.top
  }
  if (lay.is === 'flex') {
    lay.row = !line.direction?.startsWith('column')
    box.flexDirection = line.direction ?? 'row'
    if (across.items) box.alignItems = ALONG[across.items]
    if (across.place) box.justifyContent = ALONG[across.place]
  } else if (lay.is === 'grid') {
    if (across.justify) box.alignItems = ALONG[across.justify]
    const down = across.content ?? (lay.cols || lay.each ? undefined : across.items)
    if (down) box.justifyContent = ALONG[down]
  } else if (tag === 'button') box.justifyContent = 'center'
  if (lay.gap[0]) box.rowGap = lay.gap[0]
  if (lay.gap[1]) box.columnGap = lay.gap[1]

  // Beside others in columns it's as tall as they are, unless it says otherwise.
  const beside = over?.lay.is === 'grid' && (over.lay.cols || over.lay.each)
  if (beside && box.position !== 'absolute') {
    const up = across.self ?? over.lay.items
    if (up === 'center') Object.assign(box, { marginTop: 'auto', marginBottom: 'auto' })
    else if (up === 'end') box.marginTop = 'auto'
    else if ((!up || up === 'stretch' || up === 'normal') && box.height === undefined) box.flexGrow ??= 1
  }
  if (lay.is === 'grid' && across.items) lay.items = across.items
  // How it stands in what it's in.
  if (over && box.position !== 'absolute') {
    const { row, is } = over.lay
    // In a grid it's where it stands from side to side. Beside others in a row that means nothing.
    const self = is === 'flex' ? across.self : is === 'grid' ? across.beside : undefined
    if (self) box.alignSelf = ALONG[self]
    if (wide && !row) box.alignSelf ??= 'stretch'
    if (row) {
      // On a phone nothing gives way by itself. On the web everything does, but for a picture.
      if (box.flexShrink === undefined && !SVG.has(tag) && tag !== 'img') box.flexShrink = 1
    } else {
      // Nobody knows yet how tall it will be, so growing starts from its own size.
      if (box.flexBasis === 0 && box.minHeight !== 0) Object.assign(box, { flexBasis: 'auto', flexShrink: 0 })
      const own = whole || (is === 'block' && (lay.inline || PIECE.has(tag)))
      // Only as wide as what's in it. Where that then stands is for the one around it to say, if it does.
      const placed = (is === 'flex' || is === 'grid') && over.box.alignItems
      if (own && !placed && !box.spans && box.alignSelf === undefined && box.width === undefined) {
        const by = tag === 'button' ? over.letters : is === 'block' && lay.inline ? letters : undefined
        box.alignSelf = by?.align === 'center' ? 'center' : by && isAtEnd(by) ? 'flex-end' : 'flex-start'
      }
    }
  }
  if (letters.way !== from.way) box.direction = letters.way
  // Asked at the end: something that's hidden first and shown by a later rule can be pressed.
  if (from.unseen || letters.unseen) Object.assign(box, { opacity: 0, pointerEvents: 'none' })
  const spans = !!box.spans
  delete box.spans
  // It has no box: what's in it stands in the one around it.
  if (lay.is === 'contents' && over) {
    for (const k in box) delete box[k]
    Object.assign(box, { display: 'contents', alignItems: over.box.alignItems })
    Object.assign(lay, over.lay)
  } else letters.unseen = false
  if (scrolls === 'y' || scrolls === 'x') delete box.overflow

  const out: Drawn = {
    ...{
      box,
      letters,
      lay,
      vars,
      ink,
      moves,
      scrolls,
      stuck,
      stays,
      asks,
      col,
      order,
      writes,
      holds,
      fades,
      tears,
    },
    // Only a place that can hold a few at once has them over each other.
    ...{
      over: isOver && over?.lay.is === 'grid',
      whole: spans,
      wide: takes,
      tall: down,
      mine: mineOnly,
      more,
    },
  }
  asks = was
  return out
}
