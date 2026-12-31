/** Pictures: an icon's lines, a drawn logo, or a photo from somewhere. */
import {
  type ComponentProps,
  type ComponentType,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  Animated,
  Easing,
  type HostInstance,
  Image,
  type ImageStyle,
  View,
  type ViewStyle,
} from 'react-native'
import Svg, {
  Circle,
  ClipPath,
  Defs,
  Ellipse,
  G,
  Text as Letters,
  Line,
  LinearGradient,
  Mask,
  Path,
  Polyline,
  RadialGradient,
  Rect,
  Stop,
  SvgXml,
} from 'react-native-svg'
import { changed, isThere, makeDom, useChanges } from './dom.ts'
import { event, give } from './hand.ts'
import { isStill, Moves } from './moves.tsx'
import { flat, kid, Placed, useNode } from './node.tsx'
import { Here, theScreen } from './page.tsx'
import type { Drawn, Node, Props } from './style.ts'
import { type Around, color, length, named, words } from './values.ts'

export const shapes = new Map<string, ComponentType<never>>([
  ['svg', Svg],
  ['path', Path],
  ['circle', Circle],
  ['g', G],
  ['rect', Rect],
  ['line', Line],
  ['defs', Defs],
  ['polyline', Polyline],
  ['ellipse', Ellipse],
  ['clipPath', ClipPath],
  ['linearGradient', LinearGradient],
  ['mask', Mask],
  ['stop', Stop],
  ['text', Letters],
] as [string, ComponentType<never>][])

/** How long a line is, near enough to put dashes on it: along the points it's bent by. */
function long(d: string) {
  let [x, y, all] = [0, 0, 0]
  for (const [, how = '', rest = ''] of d.matchAll(/([MLHVC])([^A-Za-z]*)/g)) {
    const n = (rest.match(/-?[\d.]+/g) ?? []).map(Number)
    const across = how === 'H' || how === 'V'
    for (let i = 0; i < n.length; i += across ? 1 : 2) {
      const to = [how === 'V' ? x : n[i], how === 'H' ? y : how === 'V' ? n[i] : n[i + 1]] as [number, number]
      if (how !== 'M') all += Math.hypot(to[0] - x, to[1] - y)
      ;[x, y] = to
    }
  }
  return all || 100
}
const MINE = /^(className|style|children|key|ref|xmlns|aria-.*|role|data-.*|pathLength|shapeRendering|dir)$/
/** A colour that's written on the drawing itself may still be one of the look's. */
const INKS = /^(stroke|fill|stopColor|floodColor)$/
const given = (p: Props, { vars, letters }: Pick<Drawn, 'vars' | 'letters'>) =>
  Object.fromEntries(
    Object.entries(p).flatMap(([k, v]) => {
      if (MINE.test(k)) return []
      if (!INKS.test(k) || typeof v !== 'string' || !/var\(|color-mix\(/.test(v)) return [[k, v]]
      const is = named(v, vars)
      const around = { screen: theScreen(), vars, em: 16, line: 16, color: letters.color }
      return [[k, (is && color(is, around)) ?? v]]
    }),
  )

const FILLS: ViewStyle = { alignSelf: 'stretch' }
const less = (margin: unknown) => typeof margin === 'number' && margin < 0

/** What the look does to a shape, round the point it says. A phone wants the sum of it. */
type Matrix = [number, number, number, number, number, number]
const by = ([a, b, c, d, e, f]: Matrix, [g, h, i, j, k, l]: Matrix): Matrix => [
  ...([a * g + c * h, b * g + d * h, a * i + c * j, b * i + d * j] as const),
  ...([a * k + c * l + e, b * k + d * l + f] as const),
]
export function turned(transform: unknown, origin: unknown): Matrix | undefined {
  if (!Array.isArray(transform) || !transform.length) return
  const [x = 0, y = 0] = `${origin ?? '0 0'}`.split(' ').map((v) => Number.parseFloat(v) || 0)
  let is: Matrix = [1, 0, 0, 1, x, y]
  for (const one of transform as Record<string, unknown>[])
    for (const [k, v] of Object.entries(one)) {
      const n = Number.parseFloat(`${v}`) || 0
      const a = (n * Math.PI) / 180
      if (k === 'scale') is = by(is, [n, 0, 0, n, 0, 0])
      else if (k === 'scaleX') is = by(is, [n, 0, 0, 1, 0, 0])
      else if (k === 'scaleY') is = by(is, [1, 0, 0, n, 0, 0])
      else if (k === 'translateX') is = by(is, [1, 0, 0, 1, n, 0])
      else if (k === 'translateY') is = by(is, [1, 0, 0, 1, 0, n])
      else if (k === 'rotate') is = by(is, [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0])
    }
  return by(is, [1, 0, 0, 1, -x, -y])
}

/**
 * What a drawing is seen through: all of it on one side, and less and less towards the other. `from` and `to` are
 * parts of its width and height.
 */
let many = 0
function Fades({
  how,
  at,
  vars,
  children,
}: {
  how: string
  at: number[]
  vars: Around['vars']
  children: ReactNode
}) {
  const [id] = useState(() => `fades${many++}`)
  const [, inside = ''] = /^(?:linear|radial)-gradient\((.*)\)$/s.exec(how.trim()) ?? []
  const parts = words(inside, ',')
  const round = how.trim().startsWith('radial')
  const turn = /^to (\w+)$/.exec(parts[0] ?? '')?.[1]
  const angle = turn
    ? { top: 0, right: 90, bottom: 180, left: 270 }[turn]
    : /^-?[\d.]+deg$/.test(parts[0] ?? '')
      ? Number.parseFloat(parts[0] ?? '')
      : undefined
  const stops = parts.slice(
    angle === undefined && !/\bat\b|circle|ellipse|closest|farthest/.test(parts[0] ?? '') ? 0 : 1,
  )
  const a = ((angle ?? 180) * Math.PI) / 180
  const [x, y] = [Math.sin(a) / 2, -Math.cos(a) / 2]
  const [left = 0, top = 0, wide = 1, high = 1] = at
  const around = { screen: { w: wide, h: high, top: 0, bottom: 0 }, vars, em: 16, line: 16, color: '#000' }
  const drawn = stops.map((s, i) => {
    const [of = '', far] = words(s)
    const is = far ? length(far, around) : undefined
    return (
      <Stop
        // biome-ignore lint/suspicious/noArrayIndexKey: they never change places
        key={i}
        offset={is ? is.part / 100 + is.px / wide : i / Math.max(1, stops.length - 1)}
        stopColor="#fff"
        stopOpacity={/^(transparent|#0000|rgba?\(0, 0, 0, 0\))$/.test(of) ? 0 : 1}
      />
    )
  })
  return (
    <>
      <Defs>
        {round ? (
          <RadialGradient id={`${id}g`} cx="50%" cy="50%" r="50%">
            {drawn}
          </RadialGradient>
        ) : (
          <LinearGradient id={`${id}g`} x1={0.5 - x} y1={0.5 - y} x2={0.5 + x} y2={0.5 + y}>
            {drawn}
          </LinearGradient>
        )}
        <Mask id={id} maskUnits="userSpaceOnUse" x={left} y={top} width={wide} height={high}>
          <Rect x={left} y={top} width={wide} height={high} fill={`url(#${id}g)`} />
        </Mask>
      </Defs>
      <G mask={`url(#${id})`}>{children}</G>
    </>
  )
}

/** What a line may change by itself: its way, how thick it is, and how much of it is to be seen. */
const LINES = /^(d|strokeWidth|(stroke|fill)Opacity)$/
export function Shape({ tag, props: written }: { tag: string; props: Props }) {
  const line = useRef<{ setNativeProps(is: Props): void }>(null)
  const [changes, change] = useChanges((name, to, { marks }) => {
    if (!line.current || !LINES.test(name) || marks[name] === undefined) return false
    const { drawn } = now.current
    // The look has its own idea of it, or its dashes go by how long it is.
    if (name in drawn.ink || drawn.moves || now.current.props.pathLength) return false
    line.current.setNativeProps({ [name]: name.endsWith('Opacity') ? Number(to) : to })
    return true
  })
  const props = useMemo(() => changed(written, changes), [written, changes])
  const kids = flat(props.children as ReactNode)
    .map(kid)
    .filter((k) => k !== undefined)
  const node = useNode(tag, props, kids, undefined, props === written ? undefined : written)
  const { drawn: d } = node
  const now = useRef(node)
  now.current = node
  const view = useRef<HostInstance>(null)
  const { ref } = props
  // Only what's asked for by its own code: there are thousands of the others.
  useLayoutEffect(() => {
    if (!ref) return
    const dom = makeDom({ node: () => now.current, view: () => view.current, put: change })
    give(ref, dom)
    const gone = isThere(now.current, dom)
    return () => {
      gone()
      give(ref, null)
    }
  }, [ref, change])
  const inside = useMemo(() => ({ node, inWords: false }), [node])
  const Drawn = shapes.get(tag) as ComponentType<Props & { children?: ReactNode }>
  if (d.lay.is === 'none') return null
  if (tag === 'svg') {
    const { width, height, ...box } = d.box
    const at = /([\d.-]+) ([\d.-]+) ([\d.-]+) ([\d.-]+)/.exec(`${props.viewBox}`)?.slice(1).map(Number) ?? []
    const [, , across = 1, down = 1] = at
    // Without a size it's as wide as there's room, and as tall as its own shape makes it.
    const over = d.box.position === 'absolute'
    // All of its room, and what its margins take beside that.
    const reaches = width === undefined && !props.width && (less(box.marginStart) || less(box.marginEnd))
    const w =
      width ??
      props.width ??
      (reaches || (over && box.start !== undefined && box.end !== undefined) ? undefined : '100%')
    const h =
      height ??
      props.height ??
      (over && !(box.top !== undefined && box.bottom !== undefined) ? '100%' : undefined)
    const shape = h === undefined && !over ? { aspectRatio: across / down } : { height: h }
    // One that goes round by itself has to be a thing that can.
    const Box = d.moves ? Moves : View
    return (
      <Box
        ref={view}
        how={d.moves}
        aria-hidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
        style={[box as ViewStyle, { width: w, ...shape, flexShrink: 0 }, reaches && FILLS] as ViewStyle[]}
      >
        <Here value={inside}>
          <Drawn {...given(props, d)} {...d.ink} width="100%" height="100%" color={d.letters.color}>
            {d.fades && at.length ? (
              <Fades how={d.fades} {...{ at }} vars={d.vars}>
                {props.children as ReactNode}
              </Fades>
            ) : (
              (props.children as ReactNode)
            )}
          </Drawn>
        </Here>
      </Box>
    )
  }
  // A phone counts a line's dashes in points, and the look in parts of how long the line is.
  const parts = Number(props.pathLength)
  const round = !parts ? 1 : (tag === 'circle' ? 2 * Math.PI * Number(props.r) : long(`${props.d}`)) / parts
  const ink = { ...d.ink }
  for (const k of ['strokeDasharray', 'strokeDashoffset']) {
    const is = ink[k]
    if (Array.isArray(is)) ink[k] = is.map((n: number) => n * round)
    else if (typeof is === 'number') ink[k] = is * round
  }
  // One dash as long as all of it is there to be drawn slowly. A line stands here at once, so it's simply whole.
  if (tag !== 'circle' && parts && Number(d.ink.strokeDasharray) >= parts) {
    delete ink.strokeDasharray
    delete ink.strokeDashoffset
  }
  if (d.moves && tag === 'circle')
    return <Draws how={d.moves} vars={d.vars} round={round} {...given(props, d)} {...ink} />
  const turn = turned(d.box.transform, d.box.transformOrigin)
  // It's folded away to nothing.
  if (turn && !(turn[0] * turn[3] - turn[1] * turn[2])) return null
  const own = props.transform ? ` ${props.transform}` : ''
  const drawn = (
    <Drawn
      {...(ref ? { ref: line } : undefined)}
      {...given(props, d)}
      {...ink}
      {...(tag === 'text' && {
        ...{ fontFamily: 'Geist', fontSize: d.letters.size },
        fontWeight: d.letters.weight >= 560 ? '600' : '500',
      })}
      {...(turn && { transform: `matrix(${turn.map((n) => +n.toFixed(4)).join(' ')})${own}` })}
      {...(d.box.opacity !== undefined && { opacity: d.box.opacity as number })}
    >
      {tag === 'text' ? flat(props.children as ReactNode).join('') : (props.children as ReactNode)}
    </Drawn>
  )
  // What's in a group goes by it. A shape by itself has nothing that could.
  return kids.length ? <Here value={inside}>{drawn}</Here> : drawn
}

const Moving = Animated.createAnimatedComponent(Circle)
/** A ring that's drawn over the time its step normally takes, or that runs out as a price gets old. */
function Draws({
  how,
  vars,
  round,
  ...rest
}: Props & { how: string; vars: Record<string, string>; round: number }) {
  const [at] = useState(() => new Animated.Value(0))
  const [from, to, ms, ease] =
    how === 'draws'
      ? [100, 12, Number.parseFloat(vars['--took'] ?? '1000'), Easing.bezier(0.3, 0.5, 0.4, 1)]
      : [0, 100, Number.parseFloat(vars['--fresh'] ?? '1000'), Easing.linear]
  useEffect(() => {
    if (isStill()) return at.setValue(how === 'draws' ? 0.5 : 0)
    const run = Animated.timing(at, { toValue: 1, duration: ms, easing: ease, useNativeDriver: false })
    run.start()
    return () => run.stop()
  }, [at, how, ms, ease])
  return (
    <Moving
      {...(rest as ComponentProps<typeof Circle>)}
      strokeDashoffset={at.interpolate({ inputRange: [0, 1], outputRange: [from * round, to * round] })}
    />
  )
}

/** A logo of ours comes as its drawing, everything else as an address. */
type Source = string | { xml: string }
export function Picture({ props }: { tag: string; props: Props }) {
  const node = useNode('img', props, [])
  const drawn = <Seen node={node} props={props} />
  return node.drawn.over ? <Placed node={node}>{drawn}</Placed> : drawn
}
function Seen({ node, props }: { node: Node; props: Props }) {
  const { box } = node.drawn
  let src = props.src as Source | number
  // A phone's own pictures can't be drawings, so those are drawn like ours.
  const drawing = typeof src === 'string' && /^data:image\/svg\+xml([^,]*),(.*)$/s.exec(src)
  if (drawing)
    src = {
      xml: /;base64/.test(drawing[1] ?? '') ? atob(drawing[2] ?? '') : decodeURIComponent(drawing[2] ?? ''),
    }
  const { objectFit = 'contain', ...rest } = box
  const told = (name: string, w?: number, h?: number) => {
    const currentTarget = { naturalWidth: w, naturalHeight: h, complete: true }
    ;(props[name] as ((e: object) => void) | undefined)?.(event({ currentTarget, target: currentTarget }))
  }
  // A drawing is there as soon as it's asked for.
  const [, , , wide, high] =
    typeof src === 'object'
      ? (/viewBox="([\d.-]+) ([\d.-]+) ([\d.-]+) ([\d.-]+)"/.exec(src.xml)?.map(Number) ?? [])
      : []
  // biome-ignore lint/correctness/useExhaustiveDependencies: once for each drawing
  useEffect(() => {
    if (typeof src === 'object') told('onLoad', wide, high)
  }, [props.src])
  if (typeof src === 'object') {
    const [w, h] = [wide ?? 1, high ?? 1]
    // Drawn in one colour, for whatever it lies on.
    const ink = drawing ? undefined : node.drawn.vars['--ink']
    // A picture by itself has black for its own colour. Said here, because a view that's used again has lost it.
    const xml = ink
      ? src.xml.replaceAll(/fill="(?!none)[^"]*"/g, `fill="${ink}"`)
      : src.xml.replaceAll('currentColor', '#000')
    return (
      <View aria-hidden={!props.alt} style={[{ aspectRatio: w / h, overflow: 'hidden' }, rest as ViewStyle]}>
        <SvgXml xml={xml} width="100%" height="100%" />
      </View>
    )
  }
  if (!src) return null
  // One that comes with the app brings its own size along. As in a browser, one side given decides the other.
  const own = typeof src === 'number' ? Image.resolveAssetSource(src) : undefined
  return (
    <Image
      source={typeof src === 'number' ? src : { uri: src }}
      alt={(props.alt as string) || undefined}
      aria-hidden={!props.alt}
      onLoad={({ nativeEvent: { source: s } }) => told('onLoad', s?.width, s?.height)}
      onError={() => told('onError')}
      style={[
        { aspectRatio: box.height ? undefined : own?.width && own.height ? own.width / own.height : 1 },
        !!own && !!box.width && { height: undefined },
        !!own && !!box.height && { width: undefined },
        // A shape that's one colour, as above.
        !!node.drawn.vars['--ink'] && { tintColor: node.drawn.vars['--ink'] },
        rest as ImageStyle,
        { objectFit: objectFit as 'cover' },
      ]}
    />
  )
}
