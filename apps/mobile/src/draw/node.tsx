/** What every element of ours starts from: where it stands, how that makes it look, and how its letters are drawn. */
import {
  Children,
  type ComponentType,
  createContext,
  Fragment,
  isValidElement,
  type ReactNode,
  use,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { PixelRatio, Platform, Text, type TextStyle, View, type ViewStyle } from 'react-native'
import { BOLD } from './even.ts'
import { changed, Room, useHere, useSeen } from './page.tsx'
import { draw, isAtEnd, type Kid, type Letters, type Node, type Props, place, split, tell } from './style.ts'

export type Drawable = ComponentType<Props> & { tag?: string }
/** A fragment, or one with loose words in it, which `Together` draws. */
const isOpen = (type: unknown) => type === Fragment || (type as { open?: true }).open === true
/** Every child by itself, whatever lists and fragments they came in, each with a name of its own among them. */
export function laid(children: ReactNode, at = ''): [name: string, is: ReactNode][] {
  return Children.toArray(children).flatMap((c, i): [string, ReactNode][] =>
    isValidElement<{ children?: ReactNode }>(c) && isOpen(c.type)
      ? laid(c.props.children, `${at}${c.key ?? i}/`)
      : c === ''
        ? []
        : [[`${at}${isValidElement(c) ? c.key : i}`, c]],
  )
}
export const flat = (children: ReactNode) => laid(children).map(([, c]) => c)
export const isWord = (c: ReactNode) =>
  typeof c === 'string' || typeof c === 'number' || typeof c === 'bigint'
export const kid = (c: ReactNode): Kid | undefined =>
  isValidElement<Props>(c) ? { tag: (c.type as Drawable).tag ?? '', props: c.props } : undefined

/** The spaces too, or anyone could count how long each word is. */
export const dotted = (text: string) => text.replace(/[^\n]/g, '•')

const NOTHING: ReadonlySet<string> = new Set()

/** Which of the things in a box a component of ours is, for whatever that component draws there. */
interface Way {
  up: Node
  at: number
}
const Way = createContext<Way | undefined>(undefined)
const ways = new WeakMap<Node, Way[]>()
export function Through({ up, at, children }: Way & { children: ReactNode }) {
  const all = ways.get(up) ?? []
  ways.set(up, all)
  all[at] ??= { up, at }
  return <Way value={all[at]}>{children}</Way>
}
/** What of an element can change how it looks. */
const signature = (p: Props) => {
  let s = `${p.className ?? ''}|${JSON.stringify(p.style) ?? ''}`
  for (const k in p)
    if (/^(data-|aria-)|^(disabled|type|open|checked|dir|hidden)$/.test(k) && k !== 'aria-label')
      s += `|${k}=${p[k]}`
  return p.value === '' || p.value === undefined ? s : `${s}|v`
}

/** What stands in one place, for as far as a rule can ask about it. Worked out once for everyone there. */
const said = new WeakMap<readonly Kid[], string>()
function around(kids: readonly Kid[]) {
  let is = said.get(kids)
  if (is === undefined) {
    is = kids.map((k) => `${k.tag}.${k.props.className ?? ''}`).join()
    said.set(kids, is)
  }
  return is
}
/** `written`: what it was before something was changed on it. */
export function useNode(
  tag: string,
  props: Props,
  kids: readonly Kid[],
  is = NOTHING,
  written?: Props,
): Node {
  const { node: up } = useHere()
  const screen = use(Room)
  const way = use(Way)
  // Whatever stands deeper has a place of its own.
  const through = way?.up === up ? way.at : undefined
  const [found] = useState(() => new Set<number>())
  const asks = useRef(false)
  const seen = useSeen(() => asks.current)
  const mine = signature(props)
  // Its place among the others matters to some rules, and those can change without it.
  const beside = around(up.kids)
  const at = place({ props, written, up, through } as Node)
  const empty = flat(props.children as ReactNode).length === 0
  const all = [tag, mine, up, is, screen, beside, at, empty]
  const last = useRef<{ of: unknown[]; node: Node }>(undefined)
  // biome-ignore lint/correctness/useExhaustiveDependencies: `mine` stands for everything in `props` that a rule can ask about
  const node = useMemo(() => {
    const n = { tag, props, written, up, through, kids, is, found, cls: split(props.className) }
    const drawn = draw(n, screen)
    asks.current = drawn.asks
    const was = last.current
    // Only something it asked about has changed, and it looks as it did. Then everything that stands in it stays too.
    if (
      was &&
      all.every((x, i) => x === was.of[i]) &&
      JSON.stringify(was.node.drawn) === JSON.stringify(drawn)
    )
      return was.node
    last.current = { of: all, node: { ...n, drawn } }
    return last.current.node
  }, [...all, seen])
  node.kids = kids
  node.props = props
  node.written = written
  useLayoutEffect(() => {
    const untell = tell(node)
    if (!untell) return
    changed()
    return () => {
      untell()
      changed()
    }
  }, [node])
  return node
}

/**
 * Android rounds the size of letters up to a whole pixel, and then a label is a little too wide for its button. So it's
 * given one that is whole already, the next one down, less a hair that its own sums may lose.
 */
const sizeOf = (size: number) => {
  if (Platform.OS !== 'android') return size
  const pixels = PixelRatio.get() * Math.min(PixelRatio.getFontScale(), BIGGER)
  return Math.floor(size * pixels + 0.01) / pixels - 0.001
}
export const lettersOf = (l: Letters, inWords = false): TextStyle => ({
  fontFamily: 'Geist',
  fontWeight: l.weight >= BOLD ? '600' : '500',
  fontSize: sizeOf(l.size),
  color: l.color,
  letterSpacing: l.spacing,
  textDecorationLine: l.under,
  textDecorationColor: l.underIn,
  ...(!inWords && {
    lineHeight: Math.round((l.linePx ? l.line : l.line * l.size) * 2) / 2,
    // The phone turns these two around by itself where a page runs the other way.
    textAlign: l.align === 'center' ? 'center' : isAtEnd(l) ? 'right' : 'left',
    ...(Platform.OS === 'ios' && { writingDirection: l.own ? 'auto' : l.way }),
    // Left to itself, Android cuts letters off at their line, whatever room there is around it.
    ...(Platform.OS === 'android' && {
      ...{ includeFontPadding: false, textAlignVertical: 'center', overflow: 'visible' },
    }),
  }),
})
/**
 * An iPhone is told which way words are read. An Android phone goes by the first letter, so a sentence that starts with
 * a Latin name would run the wrong way: there an unseen letter stands before it.
 */
export const LEAD = Platform.OS === 'android' ? '\u200f' : ''
const APART = '\u2069'
/** What runs its own way among words. There it stands between two unseen marks, or "5.06 US$" is written "$US 5.06". */
export const apart = (dir: unknown, words: ReactNode) => {
  const mark = Platform.OS === 'android' && { ltr: '\u2066', rtl: '\u2067', auto: '\u2068' }[`${dir}`]
  if (!mark) return words
  return (
    <>
      {mark}
      {words}
      {APART}
    </>
  )
}
/** How tall Geist is by itself, from its own file: what it needs over and under the line it's written on. */
const TALL = 1.3
/**
 * Where lines stand close, the phone would cut off what reaches out of them. So they get room, and give it back around.
 * An iPhone also takes what's missing off the top alone, so there they go down by half of that, to where a browser has
 * them.
 */
export function roomy(l: Letters, box: Props): TextStyle {
  const missing = (l.size * TALL - (l.linePx ? l.line : l.line * l.size)) / 2
  if (missing <= 0) return box as TextStyle
  const more = Math.ceil(missing)
  const down = Platform.OS === 'ios' ? Math.round(missing * 2) / 2 : 0
  const by = (k: string, n: number) => (typeof box[k] === 'number' ? (box[k] as number) : 0) + n
  return {
    ...box,
    ...{ paddingTop: by('paddingTop', more), paddingBottom: by('paddingBottom', more) },
    ...{ marginTop: by('marginTop', down - more), marginBottom: by('marginBottom', -down - more) },
  }
}
/** Bigger for somebody who set their phone to that, as far as the pages can take. */
export const BIGGER = 1.25

/** In the same place as the one before it, and standing there the same way. */
export function Placed({ node, children }: { node: Node; children: ReactNode }) {
  const up = node.up as Node
  // When the one before it leaves, this one stays as it is and only takes over its room.
  const over = place(node) > 0
  const { alignItems, justifyContent } = up.drawn.box as ViewStyle
  // Only as wide as what it says: then there's room for the wider of the two.
  if (alignItems !== undefined && alignItems !== 'stretch')
    return (
      <View style={[{ alignItems }, over && FROM_BELOW]}>
        <View style={{ alignItems }}>{children}</View>
      </View>
    )
  return <View style={[{ alignItems }, over && [OVER, { justifyContent }]]}>{children}</View>
}
/** It takes no height of its own, and what's in it reaches up beside the one before it. */
const FROM_BELOW: ViewStyle = { height: 0, justifyContent: 'flex-end', pointerEvents: 'box-none' }
const OVER: ViewStyle = {
  ...{ position: 'absolute', top: 0, bottom: 0, start: 0, end: 0 },
  pointerEvents: 'box-none',
}

const EMPTY: Props = {}
/** `count`: which one of its kind it stands in, for a look that numbers them. */
export function Extra({ tag, count }: { tag: string; count?: number }) {
  const { drawn } = useNode(tag, EMPTY, [])
  // Many elements are asked about and few have one: it's there only where the look says what's in it.
  if (drawn.lay.is === 'none' || drawn.writes === undefined || drawn.writes === 'none') return null
  const says = /^counter/.test(drawn.writes ?? '')
    ? `${count ?? ''}`
    : /^["'](.*)["']$/.exec(drawn.writes ?? '')?.[1]
  return (
    <View aria-hidden={!says} style={drawn.box as ViewStyle}>
      {!!says && <Text style={lettersOf(drawn.letters)}>{says}</Text>}
    </View>
  )
}
