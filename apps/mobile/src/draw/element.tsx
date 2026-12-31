/**
 * One of the web's elements, drawn by the phone itself. The wallet's screens are written once: here a `div` is a view, a
 * `p` is text and a `button` is something to press, each looking the way the shared look says.
 */
import { i18n } from '@lingui/core'
import {
  type ComponentProps,
  createContext,
  Fragment,
  type ReactNode,
  type Ref,
  type RefObject,
  use,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  AccessibilityInfo,
  Animated,
  type GestureResponderEvent,
  type HostInstance,
  type LayoutChangeEvent,
  Linking,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  Text,
  type TextProps,
  type TextStyle,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native'
import { arrow } from './arrow.ts'
import { Bar, useHold } from './bar.tsx'
import { Canvas, Studio } from './canvas.tsx'
import { changed, type Dom, isThere, makeDom, NOWHERE, useChanges } from './dom.ts'
import { across, evenly, startsOf, sticksOut, widths, wordsOf } from './even.ts'
import { Field } from './field.tsx'
import { event, Form, give, handle, inTurn, Label } from './hand.ts'
import { Layer, Layers } from './layers.tsx'
import { Light } from './light.tsx'
import { type Growing, Grows, isGrowing, isStill, Moves, Opening, Slides } from './moves.tsx'
import {
  apart,
  BIGGER,
  type Drawable,
  dotted,
  Extra,
  flat,
  isWord,
  kid,
  LEAD,
  laid,
  lettersOf,
  Placed,
  roomy,
  Through,
  useNode,
} from './node.tsx'
import { Here, Room, useHere } from './page.tsx'
import { Picture, Shape, shapes } from './picture.tsx'
import { isPresent } from './present.ts'
import { usePulled } from './pulled.tsx'
import { Ring } from './ring.tsx'
import { type Sheet, sheet } from './sheet.ts'
import {
  type Drawn,
  draw,
  hasExtra,
  isAtEnd,
  type Letters,
  type Node,
  type Props,
  split,
  stand,
  straightTo,
  type Track,
} from './style.ts'
import { Clock, ClockOn, Top, useTop } from './top.tsx'
import { Torn } from './torn.tsx'
import { Unseen } from './unseen.tsx'
import { color, type Screen } from './values.ts'

/* ---- Words ---- */

const lines = (l: Letters) =>
  l.most
    ? { numberOfLines: l.most, ellipsizeMode: 'tail' as const }
    : l.oneLine
      ? { numberOfLines: 1, ellipsizeMode: l.cut ? ('tail' as const) : ('clip' as const) }
      : undefined
const NO_BOX = {}
/** Words that stand by themselves in a box. */
export function Words({
  children,
  letters,
  gives,
}: {
  children: ReactNode
  letters: Letters
  gives?: boolean
}) {
  const { node } = useHere()
  const screen = use(Room)
  const here = useMemo(() => ({ node, inWords: true }), [node])
  const even = letters.even && !letters.oneLine
  const cut = letters.cut || node.drawn.letters.cut
  const whole = letters.oneLine && !cut && flat(children).every(isWord)
  const Lines = even ? Even : whole ? Whole : Text
  return (
    <Here value={here}>
      <Lines
        style={[lettersOf(letters), roomy(letters, gives ? { flexShrink: 1 } : NO_BOX)]}
        maxFontSizeMultiplier={BIGGER}
        {...lines({ ...letters, cut })}
        {...(Lines !== Text && {
          text: read(children),
          letters,
          box: NO_BOX,
          room: gives ? undefined : across(node, screen.w),
        })}
      >
        {leads(letters)}
        {children}
      </Lines>
    </Here>
  )
}
/** Words that may not break stick out, as on a page, and are never cut off or put on two lines. */
function Whole({ text = '', letters, box, room, style, ...rest }: Known) {
  const { scale } = useScale()
  const l = letters as Letters
  const is = room === undefined ? undefined : sticksOut(text, { ...l, size: l.size * scale }, room)
  const wide = is ? { minWidth: is + num(box?.paddingStart) + num(box?.paddingEnd) } : undefined
  return <Text {...rest} style={[style, wide]} />
}
/** A text that's told about itself, because it works something out from that. */
type Known = ComponentProps<typeof Text> & {
  text?: string
  letters?: Letters
  box?: Drawn['box']
  room?: number | undefined
}
const leads = (l: Letters) => (LEAD && l.way === 'rtl' && !l.own ? LEAD : null)
/** A sentence with something bold in it comes as one piece, wherever it stands. */
export function Sentence({ children }: { children?: ReactNode }) {
  const { node, inWords } = useHere()
  if (inWords) return children
  return (
    <Words letters={node.drawn.letters} gives={node.drawn.lay.row}>
      {children}
    </Words>
  )
}

/** A few things in one place, with words among them. Straight in one of our boxes, only what's in it is seen. */
export const Together = Object.assign(
  ({ children }: { children?: ReactNode }) => {
    const { node, inWords } = useHere()
    const screen = use(Room)
    return inWords ? children : filled(children, node.drawn, node, screen)
  },
  { open: true as const },
)

/**
 * Words whose lines come out even. How much room there is, is known from the look. Where it isn't, because something
 * stands beside them, it's measured before anyone sees them.
 */
function Even({ text = '', letters, box, room, style, ref, ...rest }: Known) {
  const view = useRef<HostInstance>(null)
  const { w, scale } = useScale()
  const l = letters as Letters
  const of = `${text}|${w}|${scale}`
  const [has, setHas] = useState({ of: '', wide: 0 })
  useLayoutEffect(() => {
    if (room !== undefined || has.of === of) return
    const { width = 0, height = 0 } = view.current?.getBoundingClientRect() ?? {}
    // On one line there's nothing to even.
    setHas({ of, wide: height < l.size * scale * 2 ? 0 : width })
  })
  const [before, after] = [num(box?.paddingStart), num(box?.paddingEnd)]
  const inside = room ?? (has.of === of ? has.wide - before - after : 0)
  const sized = useMemo(() => widths(text, { ...l, size: l.size * scale }), [text, l, scale])
  const [found, setFound] = useState<{ of: string; words: number[] }>()
  const words = sized ?? (found?.of === of ? found.words : undefined)
  const wide = inside > 0 && words && evenly(words, l, inside, startsOf(text))
  const less = wide ? inside - wide : 0
  // It takes the same room as before, and leaves some of it free on the side its lines don't start from.
  const [start, end] = l.align === 'center' ? [0.5, 0.5] : isAtEnd(l) ? [1, 0] : [0, 1]
  const even = !!less && {
    paddingStart: before + less * start,
    paddingEnd: after + less * end,
  }
  const both = (v: HostInstance | null) => {
    view.current = v
    give(ref, v)
  }
  const lines = <Text ref={both} {...rest} style={[style, even]} />
  if (words) return lines
  return (
    <>
      <Measure {...{ text, style }} to={(words) => setFound({ of, words })} />
      {lines}
    </>
  )
}
/** Letters that change with the ones beside them have no width of their own. So the phone says how wide each word is. */
function Measure({ text, style, to }: { text: string; style: TextProps['style']; to(w: number[]): void }) {
  const all = useRef<HostInstance>(null)
  const pieces = ['\u00a0', ...wordsOf(text)]
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, before anyone sees it
  useLayoutEffect(() => {
    to([...(all.current?.children ?? [])].map((c) => c.getBoundingClientRect().width))
  }, [])
  return (
    <View ref={all} aria-hidden style={UNSEEN_WORDS}>
      {pieces.map((w, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: they're read once and never move
        <Text key={i} style={[style, ONE_WORD]} maxFontSizeMultiplier={BIGGER}>
          {w}
        </Text>
      ))}
    </View>
  )
}
const UNSEEN_WORDS: ViewStyle = {
  ...{ position: 'absolute', width: 9999, opacity: 0, flexDirection: 'row', pointerEvents: 'none' },
}
const ONE_WORD: TextStyle = { padding: 0, paddingTop: 0, paddingBottom: 0, margin: 0, flexShrink: 0 }
const useScale = () => {
  const { width, fontScale } = useWindowDimensions()
  return { w: width, scale: Math.min(fontScale, BIGGER) }
}

/* ---- Boxes ---- */

/** Whether it starts a line of its own among words. */
const breaks = (c: ReactNode, node: Node, screen: Screen) => {
  const k = kid(c)
  const lay = k?.tag ? draw(stand(k, node), screen).lay : undefined
  return !!lay && !lay.inline && /block|flex|grid/.test(lay.is)
}
/** Two or more things that are only letters, each in its own colour or weight. A page puts them on one line. */
const areLetters = (all: ReactNode[], node: Node, screen: Screen) =>
  all.length > 1 &&
  all.every((c) => {
    const k = kid(c)
    if (!k?.tag || shapes.has(k.tag) || k.tag === 'img') return false
    const { lay, box } = draw(stand(k, node), screen)
    // Fainter letters are still letters.
    return lay.inline && lay.is === 'line' && Object.keys(box).every((is) => /^(alignSelf|opacity)$/.test(is))
  })
/** Without the spaces a line starts and ends with. A browser leaves them out, and a phone draws them. */
function trimmed(run: ReactNode[]): ReactNode[] {
  const line = [...run]
  for (const [at, edge] of [
    [0, /^[ \n\t]+/],
    [-1, /[ \n\t]+$/],
  ] as const) {
    while (line.length && isWord(line.at(at))) {
      const rest = `${line.at(at)}`.replace(edge, '')
      line.splice(at, 1, ...(rest ? [rest] : []))
      if (rest) break
    }
  }
  return line
}
const edged = (run: ReactNode[]) =>
  [run[0], run.at(-1)].some((c) => typeof c === 'string' && /^[ \n\t]|[ \n\t]$/.test(c))
/** Words in a box get text of their own. In a line of words, everything together is one text. */
function filled(children: ReactNode, d: Drawn, node: Node, screen: Screen): ReactNode {
  const all = laid(children)
  const words = (c: ReactNode[], key: string) => (
    <Words key={key} letters={d.letters} gives={d.lay.row}>
      {c}
    </Words>
  )
  const said = all.map(([, c]) => c)
  const flows =
    d.lay.is !== 'flex' && d.lay.is !== 'grid' && (said.some(isWord) || areLetters(said, node, screen))
  const out: [string, ReactNode][] = []
  let run: ReactNode[] = []
  const end = () => {
    const line = trimmed(run)
    if (line.length) out.push([`w${out.length}`, words(line, 'w')])
    run = []
  }
  let at = -1
  for (const [name, c] of all) {
    const k = kid(c)
    if (k) at++
    if (isWord(c) || (flows && !breaks(c, node, screen))) run.push(c)
    else {
      end()
      out.push([name, k && !k.tag ? through(c, node, at) : c])
    }
  }
  end()
  sortByOrder(out, node, screen)
  const { each } = d.lay
  if (d.lay.cols) return <Beside {...{ out, d, node, screen }} cols={d.lay.cols} />
  if (each) return <Beside {...{ out, d, node, screen }} cols={out.map(() => each)} />
  if (d.lay.rows) return <Down {...{ out, d }} many={d.lay.rows} />
  return out.length > FIRST ? <Long out={out} /> : some(out)
}
/** Some stand elsewhere than where they're written. */
function sortByOrder(out: [string, ReactNode][], node: Node, screen: Screen) {
  if (!node.cls.some((c) => TURNED.has(c))) return
  const order = (c: ReactNode) => {
    const k = kid(c)
    return k?.tag ? draw(stand(k, node), screen).order : 0
  }
  out.sort((a, b) => order(a[1]) - order(b[1]))
}
/** Only these have any, and asking every element would take its time. */
const TURNED = new Set(['pk'])
const some = (out: [string, ReactNode][]) => out.map(([name, c]) => <Fragment key={name}>{c}</Fragment>)
/** Of a long list, so many at first and so many more each time. */
const FIRST = 24
const NEXT = 40
/** A list of a thousand is only made as far as somebody has read, and two pages further. */
function Long({ out }: { out: [string, ReactNode][] }) {
  const screen = use(Room)
  const [many, setMany] = useState(FIRST)
  const end = useRef<HostInstance>(null)
  const left = out.length > many
  useLayoutEffect(() => (left ? sheet.more() : undefined), [left])
  useLayoutEffect(() => {
    if (!left) return
    const look = () => {
      const at = end.current?.getBoundingClientRect().top
      if (at !== undefined && at < screen.h * 3) setMany(many + NEXT)
    }
    look()
    return sheet.watch(look)
  }, [left, many, screen.h])
  return (
    <>
      {some(out.slice(0, many))}
      {left && <View ref={end} />}
    </>
  )
}
const through = (c: ReactNode, up: Node, at: number) => <Through {...{ up, at }}>{c}</Through>
type Lot = { out: [string, ReactNode][]; d: Drawn }
/** How something wants to stand among the columns it's in. Nothing: it isn't there. */
interface Stands {
  whole?: boolean
  wide?: number | undefined
  col?: number | undefined
  /** Beside all the lines, and not in one of them. */
  tall?: boolean
  apart?: boolean
}
/** A part of ours can't be asked before it's drawn, so what it draws says it as soon as it's there. */
const Cell = createContext<{ of: Node; tell: (is: string | undefined) => void } | undefined>(undefined)
const standsAs = (d: Drawn): Stands => ({
  ...{ whole: d.whole, wide: d.wide, col: d.col, tall: d.tall },
  apart: d.box.position === 'absolute' || d.lay.is === 'none',
})
function Told({
  of,
  tell,
  children,
}: {
  of: Node
  tell: (is: string | undefined) => void
  children: ReactNode
}) {
  return <Cell value={useMemo(() => ({ of, tell }), [of, tell])}>{children}</Cell>
}
/**
 * In columns, as the look says how wide each of them is. One that names its column stands in it, and one that spans them
 * all has a line to itself.
 */
function Beside({ out, d, node, screen, cols }: Lot & { node: Node; screen: Screen; cols: Track[] }) {
  const [told, setTold] = useState<Readonly<Record<string, string | undefined>>>({})
  const tells = useRef(new Map<string, (is: string | undefined) => void>()).current
  const tellFor = (name: string) => {
    let is = tells.get(name)
    if (!is) {
      is = (says) => setTold((was) => (was[name] === says && name in was ? was : { ...was, [name]: says }))
      tells.set(name, is)
    }
    return is
  }
  const lines: { whole?: Lot['out'][number]; of: { at: number; wide: number; is: Lot['out'][number] }[] }[] =
    []
  const tall: { at: number; is: Lot['out'][number] }[] = []
  let next = cols.length
  for (const [name, c] of out) {
    const k = kid(c)
    const is: Stands = k?.tag
      ? standsAs(draw(stand(k, node), screen))
      : told[name] !== undefined
        ? JSON.parse(told[name])
        : // It has drawn nothing. It stays where it can say so when it does.
          { apart: name in told }
    const o: Lot['out'][number] = [
      name,
      k && !k.tag ? (
        // biome-ignore lint/correctness/useJsxKeyInIterable: it goes in beside its name, which is its key
        <Told of={node} tell={tellFor(name)}>
          {c}
        </Told>
      ) : (
        c
      ),
    ]
    if (is.whole || is.apart) {
      lines.push({ whole: o, of: [] })
      if (is.whole) next = cols.length
      continue
    }
    if (is.tall) {
      tall.push({ at: is.col ? is.col - 1 : cols.length - 1, is: o })
      continue
    }
    const free = cols.length - tall.length
    const wide = Math.min(free, is.wide ?? 1)
    const at = is.col ? is.col - 1 : next + wide > free ? 0 : next
    let line = lines.findLast((l) => !l.whole)
    if (!line || at < next || next >= free) {
      line = { of: [] }
      lines.push(line)
    }
    line.of.push({ at, wide, is: o })
    next = at + wide
  }
  const [down, side] = d.lay.gap
  // Without a share for anyone, what's left is shared by all of them.
  const free = !cols.some((c) => c !== 'auto' && 'share' in c)
  const { items } = d.lay
  const inner: ViewStyle = {
    alignItems: d.box.alignItems as ViewStyle['alignItems'],
    justifyContent: items === 'center' ? 'center' : items === 'end' ? 'flex-end' : undefined,
  }
  if (tall.length)
    return (
      <View style={{ flexDirection: 'row', columnGap: side, alignSelf: 'stretch' }}>
        {cols.map((c, i) => {
          const one = tall.find((t) => t.at === i)
          const all = one ? [one.is] : lines.flatMap((l) => l.of.filter((o) => o.at === i).map((o) => o.is))
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: a column is always in the same place
            <View key={i} style={[inner, { rowGap: down, justifyContent: 'center' }, sized([c], side, free)]}>
              {some(all)}
            </View>
          )
        })}
      </View>
    )
  return (
    <View style={{ rowGap: down, alignSelf: 'stretch', flexGrow: 1 }}>
      {lines.map(({ whole, of }) =>
        whole ? (
          <Fragment key={whole[0]}>{whole[1]}</Fragment>
        ) : (
          <View key={of[0]?.is[0]} style={{ flexDirection: 'row', columnGap: side, flexGrow: 1 }}>
            {cols.map((c, i) => {
              const it = of.find((o) => o.at === i)
              if (!it && of.some((o) => i > o.at && i < o.at + o.wide)) return null
              const mine = it ? cols.slice(i, i + it.wide) : [c]
              return (
                <View key={it?.is[0] ?? `n${i}`} style={[inner, sized(mine, side, free)]}>
                  {it?.is[1]}
                </View>
              )
            })}
          </View>
        ),
      )}
    </View>
  )
}
const sized = (cols: readonly Track[], gap: number, free: boolean): ViewStyle => {
  const share = cols.reduce((n, c) => n + (c !== 'auto' && 'share' in c ? c.share : 0), 0)
  if (share) {
    const least = cols.reduce((n, c) => n + (c !== 'auto' && 'share' in c ? (c.least ?? 0) : 0), 0)
    return {
      flexGrow: share,
      flexShrink: 1,
      flexBasis: 0,
      minWidth: least && least + gap * (cols.length - 1),
    }
  }
  const px = cols.reduce((n, c) => n + (c !== 'auto' && 'px' in c ? c.px : 0), gap * (cols.length - 1))
  const [first] = cols
  if (first !== 'auto' && first && 'part' in first) return { width: `${first.part}%`, flexShrink: 1 }
  return cols.includes('auto')
    ? { minWidth: px, flexGrow: free ? 1 : 0, flexShrink: 1 }
    : { width: px, flexShrink: 0 }
}
/** Down one side, and then the other. */
function Down({ out, d, many }: Lot & { many: number }) {
  const [down, side] = d.lay.gap
  const sides = Array.from({ length: Math.ceil(out.length / many) }, (_, i) =>
    out.slice(i * many, (i + 1) * many),
  )
  return (
    <View style={{ flexDirection: 'row', columnGap: side }}>
      {sides.map((of) => (
        <View key={of[0]?.[0]} style={{ flex: 1, rowGap: down }}>
          {of.map(([name, c]) => (
            <Fragment key={name}>{c}</Fragment>
          ))}
        </View>
      ))}
    </View>
  )
}

/** What a reader of the screen says for words that are drawn in another way than they're read. */
const read = (c: ReactNode): string =>
  flat(c)
    .map((x) => {
      if (isWord(x)) return `${x}`
      const k = kid(x)
      if (!k || k.props['aria-hidden']) return ''
      // A sentence in their own language has no words of its own yet, only the name it's kept under.
      if (typeof k.props.id === 'string' && !k.tag)
        return i18n
          ._(k.props.id, k.props.values as Record<string, unknown>, {
            message: k.props.message as string,
          })
          .replace(/<\/?\d+\/?>/g, '')
      return read(k.props.children as ReactNode)
    })
    .join('')
/** The words beside a field, each part by itself: "On paper, 24 words". */
const said = (c: ReactNode): string[] =>
  flat(c).flatMap((x) => {
    const k = kid(x)
    if (k) return k.props['aria-hidden'] ? [] : said(k.props.children as ReactNode)
    return isWord(x) && `${x}`.trim() ? [`${x}`.trim()] : []
  })
const SECRET = ['sc-words', 'wl-words', 'sc-pick']
const isUnseen = (c: ReactNode) => split(kid(c)?.props.className).includes('sr-only')
/** Everything that's drawn in it is said by the words that aren't, like a big amount. */
const isSaid = (all: ReactNode[]) =>
  all.some(isUnseen) &&
  all.every((c) => {
    const k = kid(c)
    return !k ? !isWord(c) : isUnseen(c) ? !!k.tag && !k.props.role : k.props['aria-hidden']
  })

const HEADS = new Set(['h1', 'h2', 'h3', 'h4'])
/** Always words, unless the look makes a box of them. */
const WORDS = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'b', 'i', 'u', 'small', 'bdi', 'strong', 'em', 'code'])
const PRESSED = new Set(['button', 'a', 'summary'])

const YES_NO: Props = { true: true, false: false }
/** `quiet`: said already by what it stands in. */
const aria = (p: Props, tag: string, quiet?: boolean) => {
  const out: Props = {}
  for (const k in p) if (k.startsWith('aria-') || k === 'role') out[k] = YES_NO[`${p[k]}`] ?? p[k]
  if (quiet) out['aria-hidden'] = true
  if (out.role === 'alert') out['aria-live'] = 'assertive'
  if (out.role === 'status') Object.assign(out, { 'aria-live': 'polite', role: undefined })
  if (HEADS.has(tag)) out.role = 'heading'
  if (tag === 'button') out.role ??= 'button'
  if (tag === 'a') out.role = 'link'
  if (p['aria-pressed'] !== undefined || p['aria-current'] !== undefined)
    out['aria-selected'] = p['aria-pressed'] === true || !!p['aria-current']
  if (p.disabled) out['aria-disabled'] = true
  // Read as one thing, by the name it was given.
  if (out['aria-live'] && out['aria-label']) out.accessible = true
  // For a list or a group: its name, without making one thing of everything in it.
  if (!PRESSED.has(tag) && !out.role && !out['aria-live']) delete out['aria-label']
  delete out['aria-pressed']
  delete out['aria-current']
  delete out['aria-invalid']
  return out
}

/** Fingers, for what follows them itself. Both phones know a finger's place on the whole screen. */
const TOUCHES = ['onTouchStart', 'onTouchMove', 'onTouchEnd', 'onTouchCancel'] as const
const POINTERS = {
  ...{ onTouchStart: 'onPointerDown', onTouchMove: 'onPointerMove' },
  ...{ onTouchEnd: 'onPointerUp', onTouchCancel: 'onPointerCancel' },
} as const
type Tell = ((e: object) => void) | undefined
/** `still`: the page under it doesn't go along with the finger. */
function touches(p: Props, dom: Dom, still: (is: boolean) => void) {
  const out: Props = {}
  for (const k of TOUCHES) {
    const [tell, points] = [p[k] as Tell, p[POINTERS[k]] as Tell]
    const own = p.onPointerDown !== undefined
    if (!tell && !points && !(own && k !== 'onTouchMove')) continue
    out[k] = ({ nativeEvent: e }: GestureResponderEvent) => {
      if (own && k !== 'onTouchMove') still(k === 'onTouchStart')
      const changedTouches = e.changedTouches.map((f) => ({
        ...{ identifier: Number(f.identifier), clientX: f.pageX, clientY: f.pageY },
      }))
      tell?.(event({ changedTouches, currentTarget: dom }))
      const [f] = changedTouches
      if (points && f)
        points(
          event({
            ...{ clientX: f.clientX, clientY: f.clientY, pointerId: f.identifier, timeStamp: e.timestamp },
            ...{ pointerType: 'touch', button: 0, isPrimary: true, currentTarget: dom, target: dom },
            // The finger is the button, and it's down until it's lifted.
            buttons: k === 'onTouchStart' || k === 'onTouchMove' ? 1 : 0,
          }),
        )
    }
  }
  return out
}

/** A page that scrolls keeps its own layout inside. */
const INSIDE = /^(padding|rowGap|columnGap|alignItems|justifyContent|flexDirection|flexWrap)/
function parted(box: Props): [outside: ViewStyle, inside: ViewStyle] {
  const [out, inn]: [Props, Props] = [{}, {}]
  for (const k in box) (INSIDE.test(k) ? inn : out)[k] = box[k]
  return [out as ViewStyle, inn as ViewStyle]
}

function Element({ tag, props: written }: { tag: string; props: Props }) {
  /** A plain box, with nothing else that moves it. */
  const plain = useRef(false)
  const [changes, change] = useChanges((name, to, { style }) => {
    const is = plain.current && name in style && straightTo(now.current.drawn.box, name, to)
    if (is) view.current?.setNativeProps({ style: is })
    return !!is && !!view.current
  })
  plain.current = false
  const props = useMemo(() => changed(written, changes), [written, changes])
  const children = props.children as ReactNode
  const here = useHere()
  const outside = use(Room)
  const kids = flat(children)
    .map(kid)
    .filter((k) => k !== undefined)
  const [press, setPress] = useState(false)
  const node = useNode(tag, props, kids, undefined, props === written ? undefined : written)
  const d = node.drawn
  const now = useRef(node)
  now.current = node
  // It's no thing of its own on the screen, so what's in it has to be quiet itself.
  const quiet = d.box.display === 'contents' && !!props['aria-hidden']
  const inside = useMemo(() => ({ node, inWords: false, quiet }), [node, quiet])
  const among = useMemo(() => ({ node, inWords: true }), [node])
  const form = use(Form)
  const turn = use(Opens)
  const tops = use(Top)
  const own = useRef<{ press?: () => void; says?: string }>({})
  const page = useRef<Sheet>(undefined)
  const { ref } = props
  const view = useRef<HostInstance>(null)
  const act = useRef<((detail?: number) => void) | undefined>(undefined)
  const [dom] = useState(() =>
    makeDom({
      ...{ node: () => now.current, view: () => view.current, put: change },
      does: {
        click: () => act.current?.(),
        // Read aloud from here on, once what it belongs to is on screen. Nothing happens while nobody has that on.
        focus: () =>
          void setTimeout(
            () => view.current && AccessibilityInfo.sendAccessibilityEvent(view.current, 'focus'),
            100,
          ),
        scrollTo(x, y) {
          const to: ScrollToOptions = typeof x === 'number' ? { left: x, ...(y && { top: y }) } : x
          const { left = 0, top = 0 } = to
          if (now.current.drawn.scrolls !== 'x') return page.current?.scrollTo(top)
          const go = () => {
            const row = view.current as unknown as { scrollTo?: (to: object) => void } | null
            row?.scrollTo?.({ x: Math.max(0, left), animated: to.behavior === 'smooth' && !isStill() })
          }
          go()
          // One that has just come can't go anywhere until the phone has put it on screen.
          requestAnimationFrame(() => requestAnimationFrame(go))
        },
      },
      read: () => page.current?.top ?? 0,
    }),
  )
  // As soon as it's there: what it stands in may measure it before it's painted.
  useLayoutEffect(() => isThere(now.current, dom), [dom])
  useLayoutEffect(() => {
    if (!ref) return
    give(ref, dom)
    return () => give(ref, null)
  }, [ref, dom])
  /** Its own size, where lengths in it go by that. */
  const [holds, setHolds] = useState<{ cw: number; ch: number }>()
  /** As much of what it stands in as it asks for, with the points that go with that. */
  const [exact, setExact] = useState<{ of: Drawn['more']; w: number; is: ViewStyle }>()
  const { more } = d
  const fits = !more || (exact?.w === outside.w && JSON.stringify(exact.of) === JSON.stringify(more))
  const measure = () => {
    if (!d.holds && fits) return
    const { width = 0, height = 0 } = view.current?.getBoundingClientRect() ?? {}
    if (!fits && more && (width || height))
      setExact({
        ...{ of: more, w: outside.w },
        is: {
          ...(more.width !== undefined && { width: width + more.width }),
          ...(more.height !== undefined && { height: height + more.height }),
        },
      })
    if (!d.holds) return
    // What stands in it goes by the room inside, without what it keeps around that.
    const cw = width - num(d.box.paddingStart) - num(d.box.paddingEnd)
    const ch = height - num(d.box.paddingTop) - num(d.box.paddingBottom)
    if (width && (holds?.cw !== cw || holds.ch !== ch)) setHolds({ cw, ch })
  }
  useLayoutEffect(measure)
  const screen = useMemo(() => (holds ? { ...outside, ...holds } : outside), [outside, holds])

  const cell = use(Cell)
  const mine = cell?.of.found === node.up?.found ? cell : undefined
  const stands = mine && JSON.stringify(standsAs(d))
  useLayoutEffect(() => {
    mine?.tell(stands)
    return () => mine?.tell(undefined)
  }, [mine, stands])

  /** Nothing happens when what was pressed is gone by the time it's its turn, or can't be pressed any more. */
  const onPress = useCallback((e?: GestureResponderEvent) => {
    // Pressed by a voice reader or by us, there's no finger. As in a browser that's told apart by `detail`.
    const detail = e?.nativeEvent?.changedTouches ? 1 : 0
    inTurn(() => view.current && act.current?.(detail))
  }, [])
  const found =
    __DEV__ && (PRESSED.has(tag) || tag === 'label' || !!props.onClick || tag === 'li' || !!props['data-n'])
  useEffect(() => {
    if (!found) return
    return isPresent({
      node: () => node,
      view: () => view.current,
      ...((PRESSED.has(tag) || tag === 'label') && { press: onPress }),
    })
  }, [found, node, tag, onPress])

  // Home's button to scan looks the same, and stands among the tools on the other side.
  // The phone's own way back closes the wallets, as pressing beside them does.
  const isBack =
    tag === 'button' &&
    ((node.cls.includes('sc-back') && node.up?.tag === 'header') || node.cls.includes('wl-away'))
  useEffect(() => (isBack ? arrow.is(onPress) : undefined), [isBack, onPress])

  // What's in it isn't made anew when it has arrived.
  const moved = useRef(false)
  moved.current ||= !!d.moves

  const cls = node.cls
  if (d.lay.is === 'none' || props.hidden) return null
  if (cls.includes('sr-only')) {
    // Among words it's read with them.
    if (here.inWords) return null
    return (
      <Here value={among}>
        <Text ref={view} {...aria(props, tag)} style={UNSEEN}>
          {children}
        </Text>
      </Here>
    )
  }
  if (cls.includes('animate-spin') && !children) return <Ring d={d} size={num(d.box.width)} />
  if (cls.includes('sc-light')) return <Light node={node} screen={screen} />
  if (tag === 'form')
    return <Form value={{ send: () => (props.onSubmit as (e: object) => void)?.(event()) }}>{box()}</Form>
  const counted = tag === 'li' && here.node.drawn.lay.counts
  if (counted) {
    const before = here.node.kids.filter((k) => k.tag === 'li').findIndex((k) => k.props === props)
    const number = `${before + 1}.`
    return (
      <View>
        <View style={NUMBER}>
          <Words letters={{ ...d.letters, weight: 600, oneLine: true }}>{number}</Words>
        </View>
        {box()}
      </View>
    )
  }
  // Being shown, being typed, and being asked for.
  if (SECRET.some((c) => cls.includes(c))) return <Unseen>{box()}</Unseen>
  return box()

  function box() {
    const { onClick, href, disabled } = props as {
      onClick?: (e: object) => void
      href?: string
      disabled?: boolean
    }
    const go = (detail = 0) => {
      const e = event({ currentTarget: dom, target: dom, detail })
      onClick?.(e)
      if (tag === 'button' && props.type === 'submit') form?.send()
      if (href && !e.stopped) void Linking.openURL(href).catch(() => undefined)
      if (tag === 'label') own.current.press?.()
      if (tag === 'summary') turn?.()
    }
    act.current = disabled ? undefined : go
    const flows = d.lay.is === 'line' || d.lay.is === 'block'
    const pressed = PRESSED.has(tag) || !!onClick
    const all = flat(children)
    const { backgroundColor: paper, boxShadow, borderColor: edge, ...rest } = d.box
    const style = (more && fits ? { ...d.box, ...exact?.is } : d.tears ? rest : d.box) as ViewStyle

    if (here.inWords && flows && !d.box.width)
      return (
        <Here value={among}>
          <Text
            ref={view}
            style={lettersOf(d.letters, true)}
            {...(pressed && !disabled && { onPress, role: 'link' })}
          >
            {apart(props.dir, children)}
          </Text>
        </Here>
      )
    const unseen = all.some(isUnseen)
    // An address is a block of its own with its own lines, and it comes from a part that says so only once it's drawn.
    if (
      flows &&
      !pressed &&
      // Nothing in it but what the look adds: that's a shape, like the knob of a switch.
      (all.length > 0 || !hasExtra(node, '::after')) &&
      ((WORDS.has(tag) && !cls.includes('sc-address')) ||
        all.some(isWord) ||
        areLetters(all, node, screen)) &&
      !kids.some((k) => shapes.has(k.tag) || k.tag === 'img') &&
      !all.some((c) => breaks(c, node, screen))
    ) {
      const says = unseen ? read(children).trim() : undefined
      const cut = d.letters.cut || here.node.drawn.letters.cut
      const Lines = !d.letters.oneLine
        ? d.letters.even
          ? Even
          : Text
        : !cut && all.every(isWord)
          ? Whole
          : Text
      const room = Lines !== Text && !here.node.drawn.lay.row ? across(node, screen.w) : undefined
      return (
        <Here value={among}>
          <Lines
            ref={view}
            {...aria(props, tag, here.quiet)}
            {...(says && { 'aria-label': says })}
            {...lines({ ...d.letters, cut })}
            {...(Lines !== Text && { text: read(children).trim(), letters: d.letters, box: d.box, room })}
            maxFontSizeMultiplier={BIGGER}
            style={[lettersOf(d.letters), roomy(d.letters, d.box)]}
          >
            {leads(d.letters)}
            {d.letters.dots
              ? dotted(read(children))
              : unseen
                ? all.filter((c) => !isUnseen(c))
                : !d.lay.inline && edged(all)
                  ? trimmed(all).map((c, i) => <Fragment key={kid(c) ? `k${i}` : i}>{c}</Fragment>)
                  : children}
          </Lines>
        </Here>
      )
    }

    const ends = props.onAnimationEnd as (() => void) | undefined
    // The whole of it can be found with a finger, and not only a dot beside it.
    const whole = !pressed && !here.quiet && isSaid(all)
    const inn = (
      <Here value={inside}>
        {d.tears && <Torn at={d.tears} paper={`${paper}`} edge={`${edge ?? paper}`} shadow={boxShadow} />}
        <BeforeAfter node={node}>
          {filled(whole ? all.filter((c) => !isUnseen(c)) : children, d, node, screen)}
        </BeforeAfter>
        {cls.includes('wl-stage') && (
          <>
            <Layers />
            <Studio />
          </>
        )}
      </Here>
    )
    if (tag === 'label') own.current.says = said(children).join(', ')
    const at = {
      ...aria(props, tag, here.quiet),
      ...(whole && { accessible: true, 'aria-label': read(children).trim() }),
      // Android fades what's in a box one by one, so a ring shone through its own middle. As one, as in a browser.
      ...(Platform.OS === 'android' &&
        typeof d.box.opacity === 'number' &&
        d.box.opacity > 0 &&
        d.box.opacity < 1 && { needsOffscreenAlphaCompositing: true }),
      // Said both ways: a list that was once told not to be touched keeps to it until it's told otherwise.
      ...('inert' in props && { pointerEvents: props.inert ? ('none' as const) : ('auto' as const) }),
      ...touches(props, dom, (is) => {
        if (d.mine) sheet.around(node)?.hold(is)
      }),
      ...((ref || d.holds || more) && {
        onLayout: () => {
          measure()
          for (const f of [...dom.sizes]) f()
        },
      }),
      ...(tag === 'summary' && { 'aria-expanded': !!here.node.props.open }),
      ...((cls.includes('sc-sheet') || cls.includes('hm-body')) && {
        onLayout: (e: LayoutChangeEvent) =>
          tops?.sheet({
            y: e.nativeEvent.layout.y,
            // Home has no sheet of its own: what follows its field is the page.
            color: `${d.box.backgroundColor ?? color(d.vars['--color-page'] ?? '', { screen, vars: d.vars, em: 0, line: 0, color: '' })}`,
            round: num(d.box.borderTopStartRadius),
          }),
      }),
    }

    if (d.stuck)
      return (
        <Stuck
          style={style}
          view={view}
          grows={isGrowing(d.moves) ? d.moves : undefined}
          onLayout={at.onLayout as Tells}
        >
          {inn}
        </Stuck>
      )
    if (d.stays !== undefined)
      return (
        <Stays {...{ ...at, view, style }} top={d.stays}>
          {inn}
        </Stays>
      )
    // As tall as the screen: written so, or held by both its edges.
    const tall = d.box.height === '100%' || (d.box.top === 0 && d.box.bottom === 0)
    // The menu of the plus lays the page's colour over all of it, and takes it away again.
    const [veil, dialog] = [cls.includes('wl-veil'), tag === 'dialog']
    const underClock = tall && (dialog || (veil && props['data-on'])) && d.box.backgroundColor
    const drawn = d.holds ? (
      <Room value={screen}>{shown()}</Room>
    ) : veil || (dialog && underClock) ? (
      <>
        {shown()}
        {underClock && <ClockOn page={String(underClock)} />}
      </>
    ) : (
      shown()
    )
    if (!d.over) return drawn
    return <Placed node={node}>{drawn}</Placed>

    function shown() {
      if (pressed || tag === 'label')
        return (
          <Pressable
            ref={view}
            {...at}
            accessible={tag !== 'label'}
            disabled={!!disabled}
            onPress={onPress}
            onPressIn={() => setPress(true)}
            onPressOut={() => setPress(false)}
            style={[style, press && !disabled && tag !== 'label' && active(node, screen)]}
          >
            {tag === 'label' ? <Label value={own.current}>{inn}</Label> : inn}
          </Pressable>
        )
      if (d.scrolls === 'x')
        return (
          <ScrollView
            // It's the phone's own part, with how it's scrolled added to it.
            ref={view as unknown as Ref<ScrollViewInstance>}
            horizontal
            // Picking a word while the keyboard is open picks it. It doesn't only put the keyboard away.
            keyboardShouldPersistTaps="handled"
            {...at}
            showsHorizontalScrollIndicator={false}
            style={[parted(d.box)[0], { flexGrow: 0 }]}
            // As wide as the page when there's less in it, so it can be spread out.
            contentContainerStyle={[parted(d.box)[1], { flexGrow: 1 }]}
          >
            {inn}
          </ScrollView>
        )
      if (d.scrolls === 'y') return scrolling(inn, at)
      if (d.moves === 'slides')
        return (
          <Slides {...at} style={style}>
            {inn}
          </Slides>
        )
      if (d.moves === 'room')
        return (
          <Opening {...at} open={d.box.height !== 0} style={style}>
            {inn}
          </Opening>
        )
      if (moved.current)
        return (
          <Moves ref={view} {...at} how={d.moves} onEnd={ends} style={style}>
            {inn}
          </Moves>
        )
      plain.current = true
      return (
        <View ref={view} {...at} style={style}>
          {inn}
        </View>
      )
    }
  }

  function scrolling(inn: ReactNode, at: Props) {
    const [outside, within] = parted(d.box)
    return (
      <Scrolling
        {...{ inn, at, outside, within, view, to: page }}
        is={cls.includes('sc') ? 'page' : cls.includes('sh-box') ? 'drawer' : 'list'}
      />
    )
  }
}
/** Shut until its first line is pressed, and shut again by the same. */
const Opens = createContext<(() => void) | undefined>(undefined)
function Details({ tag, props }: { tag: string; props: Props }) {
  const [open, setOpen] = useState(!!props.open)
  const [turn] = useState(() => () => setOpen((was) => !was))
  const all = flat(props.children as ReactNode)
  const children = open ? all : all.filter((c) => kid(c)?.tag === 'summary')
  return (
    <Opens value={turn}>
      <Element tag={tag} props={{ ...props, children, open: open || undefined }} />
    </Opens>
  )
}
const NUMBER: ViewStyle = { position: 'absolute', top: 0, end: '100%', marginEnd: 4 }
const isDark = (n: Node): boolean => (n.up ? isDark(n.up) : n.props['data-theme'] === 'dark')
/** Said, and not seen. A view that's see-through itself may be passed over by the phone's reader. */
const UNSEEN: TextStyle = {
  ...{ position: 'absolute', width: 1, height: 1, overflow: 'hidden' },
  color: 'transparent',
}

/** How it looks for as long as the finger is on it. */
function active(node: Node, screen: Screen): ViewStyle {
  return draw({ ...node, is: ACTIVE }, screen).box as ViewStyle
}
const ACTIVE: ReadonlySet<string> = new Set(['active'])

/** What the look adds in front of what's in an element, and behind it. */
function BeforeAfter({ node, children }: { node: Node; children: ReactNode }) {
  const [before, after] = [hasExtra(node, '::before'), hasExtra(node, '::after')]
  if (!before && !after) return children
  const count =
    (node.up?.kids.filter((k) => k.tag === node.tag).findIndex((k) => k.props === node.props) ?? 0) + 1
  return (
    <>
      {before && <Extra tag="::before" count={count} />}
      {children}
      {after && <Extra tag="::after" count={count} />}
    </>
  )
}
export function Scrolling({
  is: what,
  inn,
  at,
  outside,
  within,
  view: box,
  to,
}: {
  /** The page itself, a drawer over it, or a list in either. */
  is: 'page' | 'drawer' | 'list'
  inn: ReactNode
  at: Props
  outside: ViewStyle
  within: ViewStyle
  view?: RefObject<HostInstance | null>
  to: RefObject<Sheet | undefined>
}) {
  const main = what === 'page'
  const { tops, edge, scrolled, passed, under, field } = useTop()
  const [most, setMost] = useState(0)
  const { bar, holds, settled } = useHold(scrolled, most)
  const { node } = useHere()
  const at0 = useRef(node)
  const view = useRef<ScrollViewInstance>(null)
  const top = useRef(0)
  const rests = useRef(settled)
  rests.current = settled
  const [is] = useState<Sheet>(() => {
    const box = () => view.current?.getNativeScrollRef() as unknown as HTMLElement | null | undefined
    // While React is changing the page it lets go of it for a moment, and what's asked then would be lost: a tray that
    // closes sends the page back in just that moment.
    const go = (y: number, animated: boolean) => {
      const now = () => view.current?.scrollTo({ y, animated })
      if (view.current) now()
      else queueMicrotask(now)
    }
    return {
      get top() {
        return top.current
      },
      get tall() {
        return box()?.clientHeight ?? 0
      },
      get end() {
        return box()?.getBoundingClientRect().bottom ?? 0
      },
      // As it's laid out. What still rises into its place while it appears would make it longer than it is.
      get long() {
        const all = view.current?.getInnerViewRef() as unknown as HTMLElement | null | undefined
        return all?.offsetHeight ?? Number.POSITIVE_INFINITY
      },
      get settled() {
        return rests.current()
      },
      // It's there at once, and the phone says so only later. Until then nobody may count as having seen the end.
      scrollTo(y) {
        const most = is.long - is.tall
        top.current = Math.min(y, Number.isFinite(most) ? Math.max(0, most) : 0)
        go(y, false)
      },
      scrollBy: (y) => go(top.current + y, !isStill()),
      hold: (still) => (box() as HostInstance | null | undefined)?.setNativeProps({ scrollEnabled: !still }),
    }
  })
  useLayoutEffect(() => {
    to.current = is
    const all = [sheet.is(at0.current, is), ...(what === 'list' ? [] : [sheet.open(is)])]
    return () => {
      for (const over of all) over()
    }
  }, [what, is, to])
  const pulls = main && node.drawn.vars['--pulls'] === '1'
  const { pull, hold, letGo, room, control, strings } = usePulled({
    ...{ page: main, on: pulls, field, ink: node.drawn.letters.color },
    go: (y) => view.current?.scrollTo({ y, animated: !isStill() }),
  })
  // Measured before it's painted, so nothing on it changes in front of anyone.
  const measured = () => {
    sheet.moved()
    setMost(Number.isFinite(is.long) ? Math.max(0, Math.round(is.long - is.tall)) : 0)
  }
  useLayoutEffect(measured)
  const reads = useMemo(
    () => ({
      scrolled,
      all: () => (view.current?.getInnerViewRef() as unknown as HTMLElement | null | undefined) ?? null,
    }),
    [scrolled],
  )
  // The phone tells `scrolled` by itself, for as long as the page is there. Given to the page as a prop it's let go of
  // and taken up again whenever anything on the page changes, a moment later: a tray that opened moved the page in
  // between, what stays in sight never heard of it, and went off the screen.
  useLayoutEffect(() => {
    const all = view.current?.getNativeScrollRef()
    if (!all) return
    const tells = Animated.attachNativeEvent(
      all,
      'onScroll',
      [{ nativeEvent: { contentOffset: { y: scrolled } } }],
      undefined,
    )
    return () => tells.detach()
  }, [scrolled])
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    top.current = e.nativeEvent.contentOffset.y
    sheet.moved()
    if (main) passed(top.current)
    pull(top.current)
  }
  return (
    <Bar value={holds}>
      <View
        ref={box}
        style={[outside, main ? { flexBasis: 0, flexGrow: 1, flexShrink: 1 } : { overflow: 'hidden' }]}
      >
        <Animated.ScrollView
          ref={view}
          {...at}
          style={main ? { flex: 1 } : { flexGrow: 1, flexShrink: 1 }}
          contentContainerStyle={[within, { flexGrow: 1 }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          scrollEventThrottle={16}
          onScroll={onScroll}
          onTouchStart={hold}
          onScrollEndDrag={letGo}
          contentInset={room}
          refreshControl={control}
          onLayout={measured}
          onContentSizeChange={measured}
        >
          <Read value={main ? reads : undefined}>
            <Top value={main ? tops : undefined}>{inn}</Top>
          </Read>
        </Animated.ScrollView>
        {strings}
        {main && edge}
        {main && <Clock {...{ under, field }} dark={isDark(node)} />}
        {bar}
      </View>
    </Bar>
  )
}

type Tells = ((e: LayoutChangeEvent) => void) | undefined
/**
 * What has to stay in sight stands over the end of what scrolls, with the room beside it that it had where it was
 * written. The page keeps as much room free for it as it takes.
 */
function Stuck({
  style,
  view,
  grows,
  onLayout,
  children,
}: {
  style: ViewStyle
  view: RefObject<HostInstance | null>
  /** What's in it is sometimes a lot more, and then it goes there from how tall it was. */
  grows: Growing | undefined
  onLayout: Tells
  children: ReactNode
}) {
  const { node } = useHere()
  const { hold, tall } = use(Bar) ?? {}
  const form = use(Form)
  const id = useRef({})
  const { bottom, position: _, marginBottom, marginTop: __, marginStart, marginEnd, ...rest } = style as Props
  // Over the line at the bottom of a phone that has no button.
  const up = Math.max(0, num(bottom))
  const sinks = Math.max(0, -num(bottom))
  // It stands at the edge of the page here, so the room it had beside it goes inside: its own, and that of what it's in.
  // A margin that took it out over that room is a part of the sum.
  const sides = {
    paddingStart: num(rest.paddingStart) + num(marginStart),
    paddingEnd: num(rest.paddingEnd) + num(marginEnd),
    paddingBottom: num(rest.paddingBottom) + up,
  }
  let under = num(marginBottom)
  for (let u: Node | undefined = node; u && !u.drawn.scrolls; u = u.up) {
    const { box } = u.drawn
    for (const side of ['Start', 'End'] as const)
      sides[`padding${side}`] += num(box[`padding${side}`]) + num(box[`margin${side}`])
    under += num(box.paddingBottom)
  }
  // The room the page keeps under it is kept here too.
  const lift = Math.max(0, under)
  sides.paddingBottom += lift
  useLayoutEffect(() => {
    hold?.(
      id.current,
      <Form value={form}>
        {grows ? (
          <Grows how={grows} {...{ view, onLayout }} style={[rest as ViewStyle, sides]}>
            {children}
          </Grows>
        ) : (
          <View ref={view} onLayout={onLayout} pointerEvents="box-none" style={[rest as ViewStyle, sides]}>
            {children}
          </View>
        )}
      </Form>,
      sinks,
    )
  })
  useLayoutEffect(() => {
    const mine = id.current
    return () => hold?.(mine, undefined)
  }, [hold])
  if (!hold) return <View style={rest as ViewStyle}>{children}</View>
  return (
    <View
      style={{
        height: Math.max(0, (tall ?? 0) - up - lift),
        marginTop: 'auto',
        marginBottom: num(marginBottom),
      }}
    />
  )
}
const num = (v: unknown) => (typeof v === 'number' ? v : 0)

/** How far the page is, for what goes along with it, and what all of the page stands in. */
const Read = createContext<{ scrolled: Animated.Value; all: () => HTMLElement | null } | undefined>(undefined)
/**
 * Stays in sight under the top of the page once that has brought it there. The phone moves it by itself, as far as the
 * page has gone, so it never comes after the finger.
 */
function Stays({
  top,
  style,
  onLayout,
  view,
  ...rest
}: ComponentProps<typeof Animated.View> & { top: number; view: RefObject<HostInstance | null> }) {
  const { scrolled, all } = use(Read) ?? {}
  const tops = use(Top)
  const [y, setY] = useState<number>()
  /** How far down it was written. */
  const measure = () => {
    const page = all?.()
    let [at, down] = [view.current as unknown as HTMLElement | null, 0]
    for (; at && at !== page; at = at.offsetParent as HTMLElement | null) down += at.offsetTop
    setY(Math.round(down))
  }
  useEffect(() => (top ? undefined : () => tops?.head(0)), [top, tops])
  const from = y === undefined ? undefined : Math.max(0, y - top)
  const move = useMemo(
    () =>
      from === undefined || !scrolled
        ? undefined
        : scrolled.interpolate({
            ...{ inputRange: [from, from + 1], outputRange: [0, 1] },
            ...{ extrapolateLeft: 'clamp', extrapolateRight: 'extend' },
          }),
    [scrolled, from],
  )
  // What moves has nothing else to it. When the page is laid out in one movement (`tray.ts`), the phone writes back
  // whatever changed in that moment as React knows it, and React doesn't know how far this was moved: the line stood
  // somewhere on the page then, or above it, until the next scroll. Its colours change on the view inside.
  const { zIndex } = (style ?? {}) as ViewStyle
  const goes = useMemo(() => [{ zIndex }, move && { transform: [{ translateY: move }] }], [zIndex, move])
  return (
    <Animated.View pointerEvents="box-none" style={goes}>
      <Animated.View
        {...rest}
        ref={view}
        onLayout={(e) => {
          measure()
          if (!top) tops?.head(e.nativeEvent.layout.height)
          if (typeof onLayout === 'function') onLayout(e)
        }}
        style={style}
      />
    </Animated.View>
  )
}

/** Over every page, from `showModal` until it's closed. */
function Dialog({ tag, props }: { tag: string; props: Props }) {
  const [open, setOpen] = useState(false)
  const { ref } = props
  const now = useRef(open)
  now.current = open
  /** What's drawn while it's open. */
  const inside = useRef<Dom>(null)
  useLayoutEffect(() => {
    if (!ref) return
    give(ref, {
      ...handle(),
      ...{ showModal: () => setOpen(true), close: () => setOpen(false) },
      getBoundingClientRect: () => inside.current?.getBoundingClientRect() ?? NOWHERE,
      querySelector: (what: string) => inside.current?.querySelector(what) ?? null,
      querySelectorAll: (what: string) => inside.current?.querySelectorAll(what) ?? [],
      get open() {
        return now.current
      },
      ...{ dataset: {}, style: { setProperty: () => undefined, removeProperty: () => undefined } },
    })
    return () => give(ref, null)
  }, [ref])
  const cancel = useRef<() => void>(undefined)
  cancel.current = () => (props.onCancel as Tell)?.(event())
  useEffect(() => (open ? arrow.is(() => cancel.current?.()) : undefined), [open])
  if (!open) return null
  const { ref: _, ...rest } = props
  return (
    <Layer alone>
      <Element tag={tag} props={{ ...rest, open: true, ref: inside }} />
    </Layer>
  )
}

/* ---- One for each tag ---- */

const made = new Map<string, Drawable>()
export function of(tag: string): Drawable {
  let is = made.get(tag)
  if (!is) {
    const Draws =
      tag === 'input' || tag === 'textarea' || tag === 'select'
        ? Field
        : tag === 'canvas'
          ? Canvas
          : tag === 'img'
            ? Picture
            : shapes.has(tag)
              ? Shape
              : tag === 'details'
                ? Details
                : tag === 'dialog'
                  ? Dialog
                  : Element
    is = Object.assign((props: Props) => <Draws tag={tag} props={props} />, { tag, displayName: tag })
    made.set(tag, is)
  }
  return is
}
