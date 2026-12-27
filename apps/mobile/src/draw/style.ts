/**
 * What CSS works out, for a screen that has none: which rules an element fits, which of them wins, what it takes over
 * from what it stands in, and what a phone needs to be told to draw that.
 */
import LOOK from './look.gen.json' with { type: 'json' }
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
  /** Its lines come out about as long as each other, or at least no word is left alone on the last one. */
  even: false | 'all' | 'last'
  /** Not for anyone looking over a shoulder: a dot for each letter. */
  dots: boolean
}
/** How what stands in it is laid out. */
export interface Lay {
  is: 'block' | 'line' | 'flex' | 'grid' | 'contents' | 'none'
  /** It sits in a line of words, and is as wide as what's in it. */
  inline: boolean
  row: boolean
  /** So many beside each other, or so many under each other before the next column starts. */
  cols?: number
  rows?: number
  gap: [row: number, column: number]
  /** Its lines are numbered. */
  counts?: boolean
}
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
  /** Over the ones before it, in the same place. */
  over: boolean
  whole: boolean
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
  const same = placesOf(all).get(n.props)
  if (same !== undefined) return same
  if (n.through !== undefined) return n.through
  const { className } = n.props
  return className ? all.findIndex((k) => k.props.className === className) : -1
}
const beside = (n: Node, by: number): Node | undefined => {
  const i = place(n)
  const k = i < 0 ? undefined : n.up?.kids[i + by]
  return k && n.up && stand(k, n.up)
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
      const nth = /^nth-child\((\d+)\)$/.exec(is)
      return nth ? place(n) === Number(nth[1]) - 1 : n.is.has(is)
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
      // What a component of ours draws, only it knows.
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
const inside = (c: unknown): Kid[] => {
  if (Array.isArray(c)) return c.flatMap(inside)
  const is = c as { type?: { tag?: string; open?: true } | symbol; props?: Props } | undefined | null
  if (!is?.props) return []
  if (isOpen(is)) return inside(is.props.children)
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
function shelves<T extends Selector>(all: readonly T[]) {
  const by = new Map<string, number[]>()
  all.forEach((s, i) => {
    const k = key(s.parts[0])
    by.set(k, [...(by.get(k) ?? []), i])
  })
  return (n: Node): number[] => {
    const mine = [by.get('*'), by.get(n.tag), ...n.cls.map((c) => by.get(`.${c}`))].flatMap((x) => x ?? [])
    return mine.sort((a, b) => a - b)
  }
}
const rulesOf = shelves(RULES)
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
  const first = typeof says === 'string' && FIRST_LETTER.exec(says)
  return first && first[1] ? 'rtl' : 'ltr'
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

type Lengths = number | `${number}%` | 'auto' | undefined
const camel = (s: string) => s.replace(/-(\w)/g, (_, c: string) => c.toUpperCase())

/** `up` is left out for the page itself. */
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
  if (tag === 'i' || tag === 'em') letters.under = from.under
  if (tag === 'button') letters.align = 'center'
  // `u` has no line: the typeface's own file asks for one a third as thick as its letters, and a phone draws just that.
  letters.cut = false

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
      const least = /^min\(([\d.]+%),\s*([\d.]+px)\)$/.exec(v)
      if (p === 'width' && least) {
        Object.assign(box, { width: least[1], maxWidth: Number.parseFloat(least[2] as string) })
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
        if (!stuck) box.position = v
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
        const parts = v === 'none' ? ['0', '0', 'auto'] : words(v)
        const [grow = '0', shrink = '1', basis = parts.length === 1 ? '0px' : 'auto'] = parts
        Object.assign(box, { flexGrow: Number(grow), flexShrink: Number(shrink) })
        // The least it can do with: as much as is left, on a phone.
        box.flexBasis = basis === 'min-content' ? 0 : /content/.test(basis) ? 'auto' : len(basis)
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
        const same = /^repeat\((\d+)/.exec(v)
        const n = same ? Number(same[1]) : words(v).length
        if (n > 1) lay.cols = n
        else delete lay.cols
        break
      }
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
      case 'grid-column':
        whole = whole || /-1$/.test(v)
        if (/-1$/.test(v)) box.spans = true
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
          box.experimental_backgroundImage = within(image.replace(/\)\s+[a-z ]+$/, ')'), a)
          if (size) {
            const [w = 'auto', h = 'auto'] = words(size)
            Object.assign(box, {
              experimental_backgroundSize: `${w} ${h}`,
              experimental_backgroundPosition: 'center',
              experimental_backgroundRepeat: 'no-repeat',
            })
          }
        }
        break
      }
      case 'list-style':
        lay.counts = v === 'decimal'
        break
      case 'border-radius': {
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
        const [w = '0', , c] = words(v)
        box[`border${side}Width`] = Number(len(w)) || 0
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
        box.opacity = v === 'hidden' ? 0 : 1
        if (v === 'hidden') box.pointerEvents = 'none'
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
        turns.translate = [{ translateX: len(x) }, { translateY: len(y) }]
        break
      }
      case 'transform':
        turns.transform = [
          ...v.matchAll(/(translate[XY]|rotate|scale[XY]?)\(((?:[^()]|\([^()]*(?:\([^()]*\)[^()]*)*\))*)\)/g),
        ].map(([, how = '', by = '']) => ({
          [how]: /^t/.test(how) ? len(by) : /^r/.test(how) ? by : Number(by),
        }))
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
      case 'fill':
      case 'stroke':
        ink[p] = v === 'none' ? 'none' : (color(v, a) ?? v)
        break
      case 'stroke-width':
      case 'stroke-dasharray':
      case 'stroke-dashoffset':
        ink[camel(p)] = Number.parseFloat(v)
        break
      case 'vector-effect':
      case 'stroke-linecap':
      case 'stroke-linejoin':
        ink[camel(p)] = v
        break
      case '-rn-moves':
        moves = v === 'none' ? undefined : v
        break
    }
  }

  const transform = [turns.translate, turns.rotate, turns.scale, turns.transform].flatMap((t) => t ?? [])
  if (transform.length) box.transform = transform
  if (line.flow === 'column' && line.rows) lay.rows = Number(line.rows)

  // How it lays out what's in it.
  if (lay.is !== 'grid') Object.assign(lay, { cols: undefined, rows: undefined })
  if (lay.is === 'flex') {
    lay.row = !line.direction?.startsWith('column')
    box.flexDirection = line.direction ?? 'row'
    if (across.items) box.alignItems = ALONG[across.items]
    if (across.place) box.justifyContent = ALONG[across.place]
  } else if (lay.is === 'grid') {
    if (across.justify) box.alignItems = ALONG[across.justify]
    const down = across.content ?? across.items
    if (down) box.justifyContent = ALONG[down]
  } else if (tag === 'button') box.justifyContent = 'center'
  if (lay.gap[0]) box.rowGap = lay.gap[0]
  if (lay.gap[1]) box.columnGap = lay.gap[1]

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
  const spans = !!box.spans
  delete box.spans
  // It has no box: what's in it stands in the one around it.
  if (lay.is === 'contents' && over) {
    for (const k in box) delete box[k]
    Object.assign(box, { display: 'contents', alignItems: over.box.alignItems })
    Object.assign(lay, over.lay)
  }
  if (scrolls === 'y' || scrolls === 'x') delete box.overflow

  const out: Drawn = {
    ...{ box, letters, lay, vars, ink, moves, scrolls, stuck, asks },
    over: isOver,
    whole: spans,
  }
  asks = was
  return out
}
