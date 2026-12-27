/** Pictures: an icon's lines, a drawn logo, or a photo from somewhere. */
import { type ComponentProps, type ComponentType, type ReactNode, useEffect, useMemo, useState } from 'react'
import { Animated, Easing, Image, type ImageStyle, View, type ViewStyle } from 'react-native'
import Svg, {
  Circle,
  ClipPath,
  Defs,
  Ellipse,
  G,
  Line,
  LinearGradient,
  Mask,
  Path,
  Polyline,
  Rect,
  Stop,
  SvgXml,
} from 'react-native-svg'
import { event } from './hand.ts'
import { isStill } from './moves.tsx'
import { flat, kid, Placed, useNode } from './node.tsx'
import { Here } from './page.tsx'
import type { Node, Props } from './style.ts'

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
] as [string, ComponentType<never>][])

const MINE = /^(className|style|children|key|ref|xmlns|aria-.*|role|data-.*|pathLength|shapeRendering|dir)$/
const given = (p: Props) => Object.fromEntries(Object.entries(p).filter(([k]) => !MINE.test(k)))

export function Shape({ tag, props }: { tag: string; props: Props }) {
  const kids = flat(props.children as ReactNode)
    .map(kid)
    .filter((k) => k !== undefined)
  const node = useNode(tag, props, kids)
  const { drawn: d } = node
  const inside = useMemo(() => ({ node, inWords: false }), [node])
  const Drawn = shapes.get(tag) as ComponentType<Props & { children?: ReactNode }>
  if (d.lay.is === 'none') return null
  if (tag === 'svg') {
    const { width, height, ...box } = d.box
    const [, , , across = 1, down = 1] =
      /([\d.-]+) ([\d.-]+) ([\d.-]+) ([\d.-]+)/.exec(`${props.viewBox}`)?.map(Number) ?? []
    // Without a size it's as wide as there's room, and as tall as its own shape makes it.
    const w = width ?? props.width ?? '100%'
    const h = height ?? props.height
    const shape =
      h === undefined && d.box.position !== 'absolute'
        ? { aspectRatio: across / down }
        : { height: h ?? '100%' }
    return (
      <View
        aria-hidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
        style={[box as ViewStyle, { width: w, ...shape, flexShrink: 0 } as ViewStyle]}
      >
        <Here value={inside}>
          <Drawn {...given(props)} {...d.ink} width="100%" height="100%" color={d.letters.color}>
            {props.children as ReactNode}
          </Drawn>
        </Here>
      </View>
    )
  }
  // A phone counts a line's dashes in points, and the look in hundredths of the way round.
  const round = tag === 'circle' && props.pathLength ? (2 * Math.PI * Number(props.r)) / 100 : 1
  const ink = { ...d.ink }
  for (const k of ['strokeDasharray', 'strokeDashoffset'])
    if (typeof ink[k] === 'number') ink[k] = (ink[k] as number) * round
  if (d.moves && tag === 'circle')
    return <Draws how={d.moves} vars={d.vars} round={round} {...given(props)} {...ink} />
  return (
    <Drawn
      {...given(props)}
      {...ink}
      {...(d.box.opacity !== undefined && { opacity: d.box.opacity as number })}
    >
      {props.children as ReactNode}
    </Drawn>
  )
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
  if (typeof src === 'object') {
    const [, , , w = 1, h = 1] =
      /viewBox="([\d.-]+) ([\d.-]+) ([\d.-]+) ([\d.-]+)"/.exec(src.xml)?.map(Number) ?? []
    // Drawn in one colour, for whatever it lies on.
    const ink = drawing ? undefined : node.drawn.vars['--ink']
    const xml = ink ? src.xml.replaceAll(/fill="(?!none)[^"]*"/g, `fill="${ink}"`) : src.xml
    return (
      <View aria-hidden={!props.alt} style={[{ aspectRatio: w / h, overflow: 'hidden' }, rest as ViewStyle]}>
        <SvgXml xml={xml} width="100%" height="100%" />
      </View>
    )
  }
  if (!src) return null
  const told = (name: string) => (props[name] as ((e: object) => void) | undefined)?.(event())
  return (
    <Image
      source={typeof src === 'number' ? src : { uri: src }}
      alt={(props.alt as string) || undefined}
      aria-hidden={!props.alt}
      onLoad={() => told('onLoad')}
      onError={() => told('onError')}
      style={[
        { aspectRatio: box.height ? undefined : 1 },
        rest as ImageStyle,
        { objectFit: objectFit as 'cover' },
      ]}
    />
  )
}
