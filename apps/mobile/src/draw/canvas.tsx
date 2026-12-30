/**
 * What a canvas is on a phone. Whatever's drawn on it is kept as shapes and shown as a drawing, so the round code moves
 * the same way it does in a browser, and a receipt or a code becomes the same picture to share.
 */
import { type ReactNode, use, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { type HostInstance, View, type ViewStyle } from 'react-native'
import Svg, { ClipPath, Defs, G, Path, Text as SvgText } from 'react-native-svg'
import { isThere, makeDom, nodeOf } from './dom.ts'
import { give } from './hand.ts'
import { useNode } from './node.tsx'
import { Room } from './page.tsx'
import { draw, type Node, type Props, stand } from './style.ts'
import { color, type Screen } from './values.ts'

type Turned = readonly [number, number, number, number, number, number]
const STRAIGHT: Turned = [1, 0, 0, 1, 0, 0]
interface How {
  at: Turned
  fill: string
  stroke: string
  wide: number
  cap: 'butt' | 'round'
  join: 'miter' | 'round'
  dash: readonly number[]
  alpha: number
  font: string
  align: string
  base: string
  shade: { color: string; blur: number; down: number }
  clip?: { d: string; at: Turned } | undefined
}
const FRESH: How = {
  ...{ at: STRAIGHT, fill: '#000', stroke: '#000', wide: 1, cap: 'butt', join: 'miter', dash: [], alpha: 1 },
  ...{ font: '500 10px x', align: 'left', base: 'alphabetic' },
  shade: { color: 'transparent', blur: 0, down: 0 },
}
type Mark = Pick<How, 'at' | 'alpha' | 'clip'> &
  (
    | { d: string; fill: string; odd: boolean; shade?: How['shade'] }
    | { d: string; stroke: string; wide: number; cap: How['cap']; join: How['join']; dash: readonly number[] }
    | { says: string; x: number; y: number; size: number; bold: boolean; fill: string; align: string }
  )

/** How wide our letters are, from the space to the wave, in hundredths of their size. It's written in the typeface. */
const WIDE =
  '24 23 36 52 64 81 65 19 29 29 43 56 21 42 21 49 67 41 63 63 63 64 60 53 62 61 30 30 55 54 55 57 93 69 69 71 70 61 60 71 72 28 61 66 58 89 75 75 66 75 68 65 57 69 69 97 63 59 56 36 47 36 44 56 26 56 61 56 61 58 41 61 59 26 28 61 28 89 59 59 61 61 39 54 41 59 56 83 61 55 55 40 27 40 52'
    .split(' ')
    .map(Number)
/** Letters of other alphabets aren't in it. Most are narrower than this, and those of Chinese are square. */
export const widthOf = (c: string) => WIDE[(c.codePointAt(0) ?? 0) - 32] ?? (c >= '\u2e80' ? 100 : 62)
export const inFont = (font: string) => {
  const [, weight = '500', size = '10'] = /^(\d+) ([\d.]+)px/.exec(font) ?? []
  return { weight: Number(weight), bold: Number(weight) >= 560, size: Number(size) }
}

/** As much of what a browser's canvas can do as our pictures ask of it. */
class Pen {
  marks: Mark[] = []
  #how = FRESH
  #were: How[] = []
  #d = ''
  #told: () => void
  constructor(told: () => void) {
    this.#told = told
  }
  #put(m: Mark) {
    this.marks.push(m)
    this.#told()
  }
  #set(more: Partial<How>) {
    this.#how = { ...this.#how, ...more }
  }
  set fillStyle(fill: string) {
    this.#set({ fill })
  }
  set strokeStyle(stroke: string) {
    this.#set({ stroke })
  }
  set lineWidth(wide: number) {
    this.#set({ wide })
  }
  set lineCap(cap: How['cap']) {
    this.#set({ cap })
  }
  set lineJoin(join: How['join']) {
    this.#set({ join })
  }
  set globalAlpha(alpha: number) {
    this.#set({ alpha })
  }
  set font(font: string) {
    this.#set({ font })
  }
  get font() {
    return this.#how.font
  }
  set textAlign(align: string) {
    this.#set({ align })
  }
  set textBaseline(base: string) {
    this.#set({ base })
  }
  set shadowColor(color: string) {
    this.#set({ shade: { ...this.#how.shade, color } })
  }
  set shadowBlur(blur: number) {
    this.#set({ shade: { ...this.#how.shade, blur } })
  }
  set shadowOffsetY(down: number) {
    this.#set({ shade: { ...this.#how.shade, down } })
  }
  setLineDash(dash: readonly number[]) {
    this.#set({ dash })
  }
  save() {
    this.#were.push(this.#how)
  }
  restore() {
    this.#how = this.#were.pop() ?? FRESH
  }
  translate(x: number, y: number) {
    const [a, b, c, d, e, f] = this.#how.at
    this.#set({ at: [a, b, c, d, e + a * x + c * y, f + b * x + d * y] })
  }
  scale(x: number, y: number) {
    const [a, b, c, d, e, f] = this.#how.at
    this.#set({ at: [a * x, b * x, c * y, d * y, e, f] })
  }
  beginPath() {
    this.#d = ''
  }
  moveTo(x: number, y: number) {
    this.#d += `M${x} ${y}`
  }
  lineTo(x: number, y: number) {
    this.#d += `${this.#d ? 'L' : 'M'}${x} ${y}`
  }
  closePath() {
    this.#d += 'Z'
  }
  /** Only ever all the way round. */
  arc(x: number, y: number, r: number) {
    this.#d += `M${x + r} ${y}A${r} ${r} 0 1 1 ${x - r} ${y}A${r} ${r} 0 1 1 ${x + r} ${y}Z`
  }
  roundRect(x: number, y: number, w: number, h: number, r: number) {
    const turn = (to: string) => `a${r} ${r} 0 0 1 ${to}`
    this.#d += `M${x + r} ${y}h${w - 2 * r}${turn(`${r} ${r}`)}v${h - 2 * r}${turn(`${-r} ${r}`)}h${2 * r - w}${turn(`${-r} ${-r}`)}v${2 * r - h}${turn(`${r} ${-r}`)}Z`
  }
  clip() {
    this.#set({ clip: { d: this.#d, at: this.#how.at } })
  }
  fill(rule?: string) {
    const { at, alpha, clip, fill, shade } = this.#how
    this.#put({
      ...{ at, alpha, clip, fill, d: this.#d, odd: rule === 'evenodd' },
      ...(shade.blur && shade.color !== 'transparent' && { shade }),
    })
  }
  stroke(path?: { d: string }) {
    const { at, alpha, clip, stroke, wide, cap, join, dash } = this.#how
    this.#put({ at, alpha, clip, stroke, wide, cap, join, dash, d: path?.d ?? this.#d })
  }
  fillRect(x: number, y: number, w: number, h: number) {
    const { at, alpha, clip, fill } = this.#how
    this.#put({ at, alpha, clip, fill, odd: false, d: `M${x} ${y}h${w}v${h}h${-w}Z` })
  }
  /** It's always wiped as a whole. */
  clearRect() {
    this.marks = []
    this.#told()
  }
  measureText(says: string) {
    const { size } = inFont(this.#how.font)
    return { width: ([...says].reduce((n, c) => n + widthOf(c), 0) * size) / 100 }
  }
  fillText(says: string, x: number, y: number) {
    const { at, alpha, clip, fill, font, align, base } = this.#how
    const { size, bold } = inFont(font)
    // From the middle of a small letter down to the line it stands on.
    const down = base === 'middle' ? size * 0.35 : 0
    this.#put({ at, alpha, clip, fill, says, x, y: y + down, size, bold, align })
  }
}

const turned = (at: Turned) => (at === STRAIGHT ? undefined : `matrix(${at.join(' ')})`)
const ANCHOR: Record<string, 'start' | 'middle' | 'end'> = { center: 'middle', right: 'end' }
const SHADES = [1, 0.8, 0.6, 0.4, 0.2]
function Marks({ of, screen }: { of: readonly Mark[]; screen: Screen }) {
  const ink = (v: string) => color(v, { screen, vars: {}, em: 16, line: 16, color: '#000' }) ?? v
  return of.map((m, i) => {
    const clip = m.clip && `c${i}`
    const at = { transform: turned(m.at), opacity: m.alpha }
    let is: ReactNode
    if ('says' in m)
      is = (
        <SvgText
          {...at}
          x={m.x}
          y={m.y}
          fill={ink(m.fill)}
          fontFamily="Geist"
          fontWeight={m.bold ? '600' : '500'}
          fontSize={m.size}
          textAnchor={ANCHOR[m.align] ?? 'start'}
        >
          {m.says}
        </SvgText>
      )
    else if ('stroke' in m)
      is = (
        <Path
          {...at}
          d={m.d}
          fill="none"
          stroke={ink(m.stroke)}
          strokeWidth={m.wide}
          strokeLinecap={m.cap}
          strokeLinejoin={m.join}
          {...(m.dash.length && { strokeDasharray: [...m.dash] })}
        />
      )
    else is = <Path {...at} d={m.d} fill={ink(m.fill)} fillRule={m.odd ? 'evenodd' : 'nonzero'} />
    return (
      // biome-ignore lint/suspicious/noArrayIndexKey: they're drawn in this order, every time
      <G key={i}>
        {'shade' in m &&
          m.shade &&
          // A soft shadow is a few wide lines, each a little narrower than the one under it.
          SHADES.map((k) => (
            <Path
              key={k}
              d={m.d}
              transform={`translate(0 ${m.shade?.down ?? 0})`}
              fill="none"
              stroke={ink(m.shade?.color ?? '')}
              strokeOpacity={0.2}
              strokeWidth={(m.shade?.blur ?? 0) * k * 1.4}
              strokeLinejoin="round"
            />
          ))}
        {m.clip && (
          <Defs>
            <ClipPath id={clip ?? ''}>
              <Path d={m.clip.d} transform={turned(m.clip.at)} />
            </ClipPath>
          </Defs>
        )}
        {clip ? <G clipPath={`url(#${clip})`}>{is}</G> : is}
      </G>
    )
  })
}

/** One on the page. */
export function Canvas({ props }: { tag: string; props: Props }) {
  const node = useNode('canvas', props, [])
  const screen = use(Room)
  const [marks, show] = useState<readonly Mark[]>([])
  const now = useRef(node)
  now.current = node
  const view = useRef<HostInstance>(null)
  const [dom] = useState(() => {
    let soon = false
    const pen = new Pen(() => {
      if (soon) return
      soon = true
      queueMicrotask(() => {
        soon = false
        show([...pen.marks])
      })
    })
    const is = makeDom({ node: () => now.current, view: () => view.current, put: () => undefined })
    return Object.assign(is, { getContext: () => pen })
  })
  useLayoutEffect(() => isThere(now.current, dom), [dom])
  const { ref } = props
  useLayoutEffect(() => {
    give(ref, dom)
    return () => give(ref, null)
  }, [ref, dom])
  const hidden = props['aria-hidden'] === true || !props['aria-label']
  return (
    <View
      ref={view}
      accessible={!hidden}
      role="img"
      aria-hidden={hidden}
      aria-label={props['aria-label'] as string}
      style={node.drawn.box as ViewStyle}
    >
      <Svg width="100%" height="100%" viewBox={`0 0 ${props.width} ${props.height}`}>
        {useMemo(
          () => (
            <Marks of={marks} screen={screen} />
          ),
          [marks, screen],
        )}
      </Svg>
    </View>
  )
}

/* ---- One that nobody sees: it becomes a picture ---- */
interface Asked {
  id: number
  wide: number
  high: number
  is: (screen: Screen, ready: () => void) => ReactNode
  /** A PNG, in base64. */
  done: (png: string) => void
}
let asked: readonly Asked[] = []
let last = 0
const watching = new Set<() => void>()
const set = (next: readonly Asked[]) => {
  asked = next
  for (const f of [...watching]) f()
}
/** `is`: calls `ready` when all of it is there to be seen. */
export const pictured = (wide: number, high: number, is: Asked['is']) =>
  new Promise<string>((yes, no) => {
    const id = ++last
    const over = (png?: string) => {
      clearTimeout(late)
      set(asked.filter((a) => a.id !== id))
      if (png) yes(png)
      else no(new Error('No picture'))
    }
    const late = setTimeout(over, 8_000)
    set([...asked, { id, wide, high, is, done: over }])
  })
/** Where they're drawn: beside the screen, one after the other. */
export function Studio() {
  const [first] = useSyncExternalStore(
    (f) => {
      watching.add(f)
      return () => void watching.delete(f)
    },
    () => asked,
  )
  return first ? <Taken key={first.id} of={first} /> : null
}
function Taken({ of: { wide, high, is, done } }: { of: Asked }) {
  const screen = use(Room)
  const svg = useRef<Svg>(null)
  const ready = useRef(() => {
    // Two frames later, so it has been drawn.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => svg.current?.toDataURL(done, { width: wide, height: high })),
    )
  }).current
  return (
    <View
      aria-hidden
      pointerEvents="none"
      style={{ position: 'absolute', left: -10_000, width: wide, height: high }}
    >
      <Svg ref={svg} width={wide} height={high} viewBox={`0 0 ${wide} ${high}`}>
        {is(screen, ready)}
      </Svg>
    </View>
  )
}
function Ready({ tell, children }: { tell: () => void; children: ReactNode }) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: it's said once, when it's there
  useLayoutEffect(tell, [])
  return children
}

/** What `document.createElement` gives, for the two kinds our pictures make. */
export function made(tag: string) {
  const props: Props = {}
  const is = {
    tag,
    props,
    ...{ width: 300, height: 150 },
    setAttribute: (name: string, to: string) => {
      props[name] = to
    },
    remove: () => undefined,
  }
  if (tag !== 'canvas') return is
  const pen = new Pen(() => undefined)
  return Object.assign(is, {
    getContext: () => pen,
    async toBlob(give: (png: { png: string } | null) => void) {
      const { width, height } = is
      try {
        const png = await pictured(width, height, (screen, ready) => (
          <Ready tell={ready}>
            <Marks of={pen.marks} screen={screen} />
          </Ready>
        ))
        give({ png })
      } catch {
        give(null)
      }
    },
  })
}
/** The look of something on the page, or of something that isn't on it but would stand there. */
export function styleOf(of: object, screen: Screen) {
  const root = nodeOf()
  const { tag, props } = of as { tag?: string; props?: Props }
  const node = nodeOf(of) ?? (tag && props && root ? stand({ tag, props }, root) : undefined)
  const drawn = node && (node.drawn === root?.drawn ? draw(node as Node, screen) : node.drawn)
  return {
    color: drawn?.letters.color ?? '#000',
    direction: drawn?.letters.way ?? 'ltr',
    flexDirection: (drawn?.box.flexDirection as string) ?? 'row',
    getPropertyValue: (name: string) => drawn?.vars[name] ?? '',
  }
}
