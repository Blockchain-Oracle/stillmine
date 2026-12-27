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
import { across, evenly, sticksOut, widths, wordsOf } from './even.ts'
import { Field } from './field.tsx'
import { event, Form, give, handle, inTurn, Label } from './hand.ts'
import { Light } from './light.tsx'
import { isStill, Moves, Opening, Slides } from './moves.tsx'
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
import { Ring } from './ring.tsx'
import { type Sheet, sheet } from './sheet.ts'
import { type Drawn, draw, isAtEnd, type Letters, type Node, type Props, split, stand } from './style.ts'
import { Clock, Top, useTop } from './top.tsx'
import { Unseen } from './unseen.tsx'
import { color, type Screen } from './values.ts'

/* ---- Words ---- */

const lines = (l: Letters) =>
  l.oneLine ? { numberOfLines: 1, ellipsizeMode: l.cut ? ('tail' as const) : ('clip' as const) } : undefined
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
  const wide = inside > 0 && words && evenly(words, l, inside)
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
  const flows = d.lay.is !== 'flex' && d.lay.is !== 'grid' && all.some(([, c]) => isWord(c))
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
  if (d.lay.cols) return <Beside {...{ out, d, node, screen }} many={d.lay.cols} />
  if (d.lay.rows) return <Down {...{ out, d }} many={d.lay.rows} />
  return out.length > FIRST ? <Long out={out} /> : some(out)
}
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
type Lot = { out: [string, ReactNode][]; d: Drawn; many: number }
/** So many to a line, each as wide as the others. One that spans them all has a line to itself. */
function Beside({ out, d, node, screen, many }: Lot & { node: Node; screen: Screen }) {
  const lines: { whole: boolean; of: Lot['out'] }[] = []
  for (const o of out) {
    const k = kid(o[1])
    const whole = !!k?.tag && draw(stand(k, node), screen).whole
    const last = lines.at(-1)
    if (whole || !last || last.whole || last.of.length >= many) lines.push({ whole, of: [o] })
    else last.of.push(o)
  }
  const [down, side] = d.lay.gap
  const one: ViewStyle = { flex: 1, minWidth: 0, alignItems: d.box.alignItems as ViewStyle['alignItems'] }
  return (
    <View style={{ rowGap: down, alignSelf: 'stretch' }}>
      {lines.map(({ whole, of }) =>
        whole ? (
          <Fragment key={of[0]?.[0]}>{of[0]?.[1]}</Fragment>
        ) : (
          <View key={of[0]?.[0]} style={{ flexDirection: 'row', columnGap: side }}>
            {of.map(([name, c]) => (
              <View key={name} style={one}>
                {c}
              </View>
            ))}
            {of.length < many && (
              <View style={{ flex: many - of.length, marginStart: side * (many - of.length - 1) }} />
            )}
          </View>
        ),
      )}
    </View>
  )
}
/** Down one side, and then the other. */
function Down({ out, d, many }: Lot) {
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
const TOUCHES = ['onTouchStart', 'onTouchEnd', 'onTouchCancel'] as const
function touches(p: Props, view: { current: HostInstance | null }) {
  const out: Props = {}
  for (const k of TOUCHES) {
    const tell = p[k] as ((e: object) => void) | undefined
    if (!tell) continue
    out[k] = ({ nativeEvent: e }: GestureResponderEvent) => {
      const changedTouches = e.changedTouches.map((f) => ({
        identifier: Number(f.identifier),
        clientX: f.pageX,
        clientY: f.pageY,
      }))
      if (view.current) tell(event({ changedTouches, currentTarget: view.current }))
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

function Element({ tag, props }: { tag: string; props: Props }) {
  const children = props.children as ReactNode
  const here = useHere()
  const screen = use(Room)
  const kids = flat(children)
    .map(kid)
    .filter((k) => k !== undefined)
  const [press, setPress] = useState(false)
  const node = useNode(tag, props, kids)
  const d = node.drawn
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
  useEffect(() => {
    if (!ref || tag === 'input' || tag === 'textarea') return
    // Read aloud from here on, once what it belongs to is on screen. Nothing happens while nobody has that on.
    const focus = () =>
      void setTimeout(
        () => view.current && AccessibilityInfo.sendAccessibilityEvent(view.current, 'focus'),
        100,
      )
    give(ref, handle({ focus, scrollTo: (_, y) => page.current?.scrollTo(y) }))
    return () => give(ref, null)
  }, [ref, tag])

  const view = useRef<HostInstance>(null)
  const act = useRef<(() => void) | undefined>(undefined)
  /** Nothing happens when what was pressed is gone by the time it's its turn, or can't be pressed any more. */
  const onPress = useCallback(() => inTurn(() => view.current && act.current?.()), [])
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
    const go = () => {
      const e = event({ currentTarget: handle(), target: handle() })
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
    const style = d.box as ViewStyle

    if (here.inWords && flows)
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
      ((WORDS.has(tag) && !cls.includes('sc-address')) || all.some(isWord)) &&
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
        <BeforeAfter node={node}>
          {filled(whole ? all.filter((c) => !isUnseen(c)) : children, d, node, screen)}
        </BeforeAfter>
      </Here>
    )
    if (tag === 'label') own.current.says = said(children).join(', ')
    const at = {
      ...aria(props, tag, here.quiet),
      ...(whole && { accessible: true, 'aria-label': read(children).trim() }),
      ...(props.inert ? { pointerEvents: 'none' as const } : undefined),
      ...touches(props, view),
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

    if (d.stuck) return <Stuck style={style}>{inn}</Stuck>
    const drawn = shown()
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
            horizontal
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
          <Moves {...at} how={d.moves} onEnd={ends} style={style}>
            {inn}
          </Moves>
        )
      return (
        <View ref={view} {...at} style={style}>
          {inn}
        </View>
      )
    }
  }

  function scrolling(inn: ReactNode, at: Props) {
    const [outside, within] = parted(d.box)
    return <Scrolling {...{ inn, at, outside, within, to: page }} main={cls.includes('sc')} />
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
  const has = (tag: string) => MORE[tag]?.some((c) => node.cls.includes(c) || node.tag === c)
  if (!has('::before') && !has('::after')) return children
  return (
    <>
      {has('::before') && <Extra tag="::before" />}
      {children}
      {has('::after') && <Extra tag="::after" />}
    </>
  )
}
const MORE: Record<string, string[]> = { '::after': ['sc-toggle'], '::before': [] }
function Scrolling({
  main,
  inn,
  at,
  outside,
  within,
  to,
}: {
  /** The page itself, and not a list in it. */
  main: boolean
  inn: ReactNode
  at: Props
  outside: ViewStyle
  within: ViewStyle
  to: RefObject<Sheet | undefined>
}) {
  const { tops, edge, scrolled, passed, under, field } = useTop()
  const [most, setMost] = useState(0)
  const { bar, holds, settled } = useHold(scrolled, most)
  const { node } = useHere()
  const view = useRef<ScrollViewInstance>(null)
  const top = useRef(0)
  const rests = useRef(settled)
  rests.current = settled
  const [is] = useState<Sheet>(() => {
    const box = () => view.current?.getNativeScrollRef() as unknown as HTMLElement | null | undefined
    const go = (y: number, animated: boolean) => view.current?.scrollTo({ y, animated })
    return {
      get top() {
        return top.current
      },
      get tall() {
        return box()?.clientHeight ?? 0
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
    return main ? sheet.open(is) : undefined
  }, [main, is, to])
  // Measured before it's painted, so nothing on it changes in front of anyone.
  const measured = () => {
    if (main) sheet.moved()
    setMost(Number.isFinite(is.long) ? Math.max(0, Math.round(is.long - is.tall)) : 0)
  }
  useLayoutEffect(measured)
  const moved = main ? sheet.moved : undefined
  const onScroll = useMemo(
    () =>
      Animated.event<{ contentOffset: { y: number } }>(
        [{ nativeEvent: { contentOffset: { y: scrolled } } }],
        {
          useNativeDriver: true,
          listener: (e) => {
            top.current = e.nativeEvent.contentOffset.y
            moved?.()
            if (main) passed(top.current)
          },
        },
      ),
    [scrolled, moved, main, passed],
  )
  return (
    <Bar value={holds}>
      <View style={[outside, { flexBasis: 0, flexGrow: 1, flexShrink: 1 }]}>
        <Animated.ScrollView
          ref={view}
          {...at}
          style={{ flex: 1 }}
          contentContainerStyle={[within, { flexGrow: 1 }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          scrollEventThrottle={16}
          onScroll={onScroll}
          onLayout={measured}
          onContentSizeChange={measured}
        >
          <Top value={main ? tops : undefined}>{inn}</Top>
        </Animated.ScrollView>
        {main && edge}
        {main && <Clock {...{ under, field }} dark={isDark(node)} />}
        {bar}
      </View>
    </Bar>
  )
}

/**
 * What has to stay in sight stands over the end of what scrolls, with the room beside it that it had where it was
 * written. The page keeps as much room free for it as it takes.
 */
function Stuck({ style, children }: { style: ViewStyle; children: ReactNode }) {
  const { node } = useHere()
  const { hold, tall } = use(Bar) ?? {}
  const form = use(Form)
  const id = useRef({})
  const { bottom, position: _, marginBottom, marginTop: __, ...rest } = style as Props
  // Over the line at the bottom of a phone that has no button.
  const up = Math.max(0, num(bottom))
  const sinks = Math.max(0, -num(bottom))
  const sides = { paddingStart: 0, paddingEnd: 0, paddingBottom: num(rest.paddingBottom) + up }
  for (let u: Node | undefined = node; u && !u.drawn.scrolls; u = u.up)
    for (const side of ['Start', 'End'] as const)
      sides[`padding${side}`] += num(u.drawn.box[`padding${side}`]) + num(u.drawn.box[`margin${side}`])
  useLayoutEffect(() => {
    hold?.(
      id.current,
      <Form value={form}>
        <View pointerEvents="box-none" style={[rest as ViewStyle, sides]}>
          {children}
        </View>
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
      style={{ height: Math.max(0, (tall ?? 0) - up), marginTop: 'auto', marginBottom: num(marginBottom) }}
    />
  )
}
const num = (v: unknown) => (typeof v === 'number' ? v : 0)

/* ---- One for each tag ---- */

const made = new Map<string, Drawable>()
export function of(tag: string): Drawable {
  let is = made.get(tag)
  if (!is) {
    const Draws =
      tag === 'input' || tag === 'textarea' || tag === 'select'
        ? Field
        : tag === 'img'
          ? Picture
          : shapes.has(tag)
            ? Shape
            : tag === 'details'
              ? Details
              : Element
    is = Object.assign((props: Props) => <Draws tag={tag} props={props} />, { tag, displayName: tag })
    made.set(tag, is)
  }
  return is
}
