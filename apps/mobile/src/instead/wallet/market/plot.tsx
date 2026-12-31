/**
 * The graph of a price, drawn by the phone. The website's own engine works out every line of it, and here it only gets
 * another pen and another hand: a finger goes along the line, pulls the candles, or holds still to look at one.
 */
import { t } from '@lingui/core/macro'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  Animated,
  type GestureResponderEvent,
  type HostInstance,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native'
import { Minus, Plus } from '../../../../../../packages/ui/src/icons/bold.tsx'
import { Onward } from '../../../../../../packages/ui/src/icons/bold-market.tsx'
import { Face } from '../../../../../../packages/ui/src/wallet/face.tsx'
import { type Aim, moveTo, pressAim, useAim } from '../../../../../../packages/ui/src/wallet/market/aim.ts'
import type { Inks, Pen, Pin } from '../../../../../../packages/ui/src/wallet/market/drawing.ts'
import {
  asSaid,
  PinFace,
  type PlotOf,
  RingFace,
  type Shown,
  usePins,
} from '../../../../../../packages/ui/src/wallet/market/plot.tsx'
import { useGraph } from '../../../../../../packages/ui/src/wallet/market/plot-of.ts'
import { useInk } from '../../../draw/ink.ts'
import { isStill } from '../../../draw/moves.tsx'
import { useHere } from '../../../draw/page.tsx'
import { type Paged, Paper, QuickPen } from '../../../draw/paper.tsx'
import { sheet } from '../../../draw/sheet.ts'
import type { Node } from '../../../draw/style.ts'

export type { PlotOf, Shown }

/** This far, and it's either going along the graph or down the page. Held this long before that, it's looking. */
const [SURE, HOLDS] = [7, 210]
/** Let go within this many milliseconds of moving, and it glides on. */
const FLUNG = 60
/** Whoever has the screen read to them hears where they are for this long. */
const READ_MS = 8_000

export const Plot = (p: PlotOf) => (
  <div className="gr-plot">
    <Drawing {...p} />
  </div>
)

const number = (is = 0) => new Animated.Value(is, { useNativeDriver: true })
interface Part {
  x: Animated.Value
  y: Animated.Value
  shows: Animated.Value
}
const part = (): Part => ({ x: number(), y: number(), shows: number() })
interface Hand {
  going: 'line' | 'looks' | 'pulls' | 'pinches' | 'down' | undefined
  left: number
  top: number
  x: number
  y: number
  at: number
  speed: number
  apart: number
  holds: ReturnType<typeof setTimeout> | undefined
}

function Drawing({ label, says, tag, dots, onRing, children, ...p }: PlotOf) {
  const { kind } = p
  const { ink } = useInk()
  const { node } = useHere()
  const now = useRef<Inks>(undefined)
  now.current = {
    ...{ ink: ink('--color-ink'), soft: ink('--color-soft'), page: ink('--color-page') },
    ...{ weave: ink('--weave'), up: ink('--color-up'), down: ink('--color-down') },
    ...{ inWash: ink('--color-in-wash'), outWash: ink('--color-out-wash') },
    dark: isDark(node),
  }
  const box = useRef<HostInstance>(null)
  const paper = useRef<Paged>(null)
  const [size, setSize] = useState<[number, number]>([0, 0])
  const [back, setBack] = useState(false)
  const [held, setHeld] = useState<string>()
  const [falls, setFalls] = useState(false)
  /** Where each bell is: at its height, or at an edge, and whether it can be pressed. */
  const [edges, setEdges] = useState<Record<string, string>>({})
  const [parts] = useState(() => new Map<string, Part>())
  const partOf = (name: string) => {
    const has = parts.get(name) ?? part()
    parts.set(name, has)
    return has
  }

  const graph = useGraph({ ...p, dots, onBack: setBack }, () => {
    const pen = new QuickPen()
    let caught: string | undefined
    let good = true
    return {
      pen: pen as unknown as Pen,
      coarse: true,
      inks: () => now.current as Inks,
      still: isStill(),
      soon: (then) =>
        requestAnimationFrame((at) => {
          caught = undefined
          then(at)
          paper.current?.show(pen)
          setHeld(caught)
        }),
      put: (what, { x, y, shows, held, at }) => {
        const it = partOf(what)
        if (what === 'tag') {
          // A price that stands still has a colour too, so it only changes with one that's seen.
          if (shows > 0 && good !== x > 0) {
            good = x > 0
            setFalls(!good)
          }
        } else it.x.setValue(x)
        it.y.setValue(y)
        it.shows.setValue(shows)
        if (held) caught = what
        const edge = at && (shows > 0.5 ? at : 'off')
        if (edge) setEdges((all) => (all[what] === edge ? all : { ...all, [what]: edge }))
      },
      tap: () => navigator.vibrate(3),
    }
  })
  const of = Object.values(now.current).join(' ')
  // biome-ignore lint/correctness/useExhaustiveDependencies: another theme, or another colour of the coin
  useEffect(() => graph.current?.recolour(), [of, graph])

  const measure = useCallback(() => {
    const { width, height } = box.current?.getBoundingClientRect() ?? { width: 0, height: 0 }
    if (!width || !height) return
    setSize((was) => (was[0] === width && was[1] === height ? was : [width, height]))
    graph.current?.size(width, height)
  }, [graph])
  useLayoutEffect(measure, [measure])

  const h = useRef<Hand>({ ...{ going: undefined, left: 0, top: 0, x: 0, y: 0 }, ...REST })
  const looks = (going: Hand['going']) => {
    h.current.going = going
    // The page stays where it is while a finger is on the graph.
    sheet.now?.hold(going !== undefined && going !== 'down')
  }
  useEffect(() => () => [clearTimeout(h.current.holds), sheet.now?.hold(false)].forEach(nothing), [])
  const ends = (speed = 0) => {
    clearTimeout(h.current.holds)
    looks(undefined)
    if (speed) graph.current?.let(speed)
    graph.current?.touch()
  }
  const two = ({ nativeEvent: { touches } }: GestureResponderEvent) => {
    const [a, b] = touches
    if (!a || !b) return undefined
    return {
      far: Math.max(1, Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY)),
      middle: (a.pageX + b.pageX) / 2 - h.current.left,
    }
  }
  const hand = {
    onStartShouldSetResponder: () => true,
    onResponderGrant({ nativeEvent: { pageX, pageY } }: GestureResponderEvent) {
      const { left = 0, top = 0 } = box.current?.getBoundingClientRect() ?? {}
      const [x, y] = [pageX - left, pageY - top]
      clearTimeout(h.current.holds)
      h.current = { ...{ going: undefined, left, top, x, y }, ...REST, at: performance.now() }
      graph.current?.let(0)
      if (kind === 'line') return graph.current?.touch(x, y)
      h.current.holds = setTimeout(() => {
        looks('looks')
        navigator.vibrate(8)
        graph.current?.touch(h.current.x, h.current.y)
      }, HOLDS)
    },
    onResponderMove(e: GestureResponderEvent) {
      const o = h.current
      const [x, y] = [e.nativeEvent.pageX - o.left, e.nativeEvent.pageY - o.top]
      const both = kind === 'bars' ? two(e) : undefined
      if (both) {
        clearTimeout(o.holds)
        if (o.going !== 'pinches') {
          looks('pinches')
          graph.current?.touch()
        } else graph.current?.zoom(o.apart / both.far, both.middle)
        o.apart = both.far
        return
      }
      // One finger of two was lifted: the other doesn't begin to pull with a jump.
      if (o.going === 'pinches') return
      if (!o.going) {
        const [across, down] = [Math.abs(x - o.x), Math.abs(y - o.y)]
        if (Math.max(across, down) < SURE) return kind === 'line' ? graph.current?.touch(x, y) : undefined
        clearTimeout(o.holds)
        looks(across < down ? 'down' : kind === 'line' ? 'line' : 'pulls')
        if (o.going === 'down') return graph.current?.touch()
      }
      if (o.going === 'pulls') {
        const [by, at] = [x - o.x, performance.now()]
        graph.current?.pull(by)
        o.speed = (o.speed + by / Math.max(4, at - o.at)) / 2
        o.at = at
      } else if (o.going !== 'down') graph.current?.touch(x, y)
      o.x = x
      o.y = y
    },
    onResponderTerminationRequest: () => !h.current.going || h.current.going === 'down',
    onResponderRelease() {
      const { going, speed, at } = h.current
      ends(going === 'pulls' && performance.now() - at < FLUNG ? speed : 0)
    },
    onResponderTerminate: () => ends(),
  }
  const read = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(read.current), [])
  const step = (way: -1 | 1) => {
    graph.current?.step(way)
    clearTimeout(read.current)
    read.current = setTimeout(() => graph.current?.touch(), READ_MS)
  }

  const [tagged, fades] = [partOf('tag'), partOf('fades')]
  return (
    <>
      <View
        ref={box}
        onLayout={measure}
        style={StyleSheet.absoluteFill}
        {...hand}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: says }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
      >
        <Paper at={paper} wide={size[0]} high={size[1]} />
      </View>
      <Animated.View
        pointerEvents="none"
        style={[FADES, { opacity: fades.shows, transform: [{ translateX: fades.x }] }]}
      >
        <i className="gr-fades" />
      </Animated.View>
      {dots.map((d) => {
        const { x, y, shows } = partOf(d.id)
        return (
          <Animated.View
            key={d.id}
            pointerEvents="none"
            style={[DOT, { opacity: shows, transform: [{ translateX: x }, { translateY: y }] }]}
          >
            <span
              className="gr-dot"
              data-way={d.way}
              data-face={d.face ? '' : undefined}
              data-held={d.id === held || undefined}
            >
              <i>
                {d.face ? (
                  <Face {...d.face} size={26} />
                ) : d.way === 'bought' ? (
                  <Plus size={11} />
                ) : (
                  <Minus size={11} />
                )}
              </i>
            </span>
          </Animated.View>
        )
      })}
      <Animated.View
        pointerEvents="none"
        style={[TAG, { opacity: tagged.shows, transform: [{ translateY: tagged.y }] }]}
      >
        <span className="gr-tag" data-way={falls ? 'down' : 'up'}>
          {tag}
        </span>
      </Animated.View>
      {children}
      {p.rings.map((r) => {
        const { x, y, shows } = partOf(r.id)
        const edge = edges[r.id] ?? 'off'
        const usd = p.price(r.usd)
        return (
          <Animated.View
            key={r.id}
            pointerEvents={edge === 'off' ? 'none' : 'box-none'}
            style={[RING, { opacity: shows, transform: [{ translateX: x }, { translateY: y }] }]}
          >
            <button
              type="button"
              className="gr-ring"
              data-at={edge}
              inert={edge === 'off'}
              aria-label={t`Tell me at ${usd}. Change it`}
              onClick={() => onRing(r.id)}
            >
              <RingFace says={usd} />
            </button>
          </Animated.View>
        )
      })}
      <Tags
        {...{ pins: p.pins, onPin: p.onPin, partOf, edges }}
        box={() => box.current?.getBoundingClientRect().top ?? 0}
        heightOf={(id) => graph.current?.pinAt(id) ?? 0}
        priceAt={(y) => graph.current?.priceAt(y)}
      />
      <Handle
        {...{ aim: p.aim, price: p.price, at: partOf('aim') }}
        box={() => box.current?.getBoundingClientRect().top ?? 0}
        heightOf={(usd) => graph.current?.heightOf(usd) ?? 0}
        priceAt={(y) => graph.current?.priceAt(y)}
      />
      <button
        type="button"
        className="gr-now"
        data-on={back || undefined}
        inert={!back}
        aria-label={t`Back to now`}
        onClick={() => graph.current?.toNow()}
      >
        <Onward size={20} />
      </button>
    </>
  )
}

/** The prices of a trade. What's still being chosen goes up and down with a finger. */
function Tags({
  pins,
  onPin,
  partOf,
  edges,
  box,
  heightOf,
  priceAt,
}: Pick<PlotOf, 'pins' | 'onPin'> & {
  partOf: (name: string) => Part
  edges: Record<string, string>
  /** Where the graph is on the screen. */
  box: () => number
  heightOf: (id: Pin['id']) => number
  priceAt: (y: number) => number | undefined
}) {
  const from = useRef<{ top: number; under: number; last?: number | undefined }>(undefined)
  const [pulled, setPulled] = useState<Pin['id']>()
  return usePins(pins).map(({ of, on }) => {
    const { id, says } = of
    const { x, y, shows } = partOf(`pin-${id}`)
    const edge = edges[`pin-${id}`] ?? 'off'
    const lets = () => {
      const { last } = from.current ?? {}
      if (!from.current) return
      from.current = undefined
      sheet.now?.hold(false)
      setPulled(undefined)
      onPin({ id, held: false, ...(last !== undefined && { usd: last }) })
    }
    const pull = {
      onStartShouldSetResponder: () => on,
      onResponderGrant({ nativeEvent: { pageY } }: GestureResponderEvent) {
        sheet.now?.hold(true)
        const top = box()
        from.current = { top, under: pageY - top - heightOf(id) }
        setPulled(id)
        navigator.vibrate(3)
      },
      onResponderMove({ nativeEvent: { pageY } }: GestureResponderEvent) {
        const o = from.current
        const usd = o && priceAt(pageY - o.top - o.under)
        if (!o || usd === undefined) return
        o.last = usd
        onPin({ id, usd, held: true })
      },
      onResponderTerminationRequest: () => false,
      onResponderRelease: lets,
      onResponderTerminate: lets,
    }
    const face = (
      <div
        className="gr-pin"
        data-is={id}
        data-at={edge}
        data-pulls={of.pulls ? '' : undefined}
        data-pulled={pulled === id ? '' : undefined}
      >
        <PinFace of={of} />
      </div>
    )
    return (
      <Animated.View
        key={id}
        pointerEvents={of.pulls && edge !== 'off' ? 'box-none' : 'none'}
        style={[RING, { opacity: shows, transform: [{ translateX: x }, { translateY: y }] }]}
      >
        {of.pulls ? (
          <View
            style={PIN}
            {...pull}
            accessible={on}
            accessibilityRole="adjustable"
            accessibilityLabel={says}
            accessibilityValue={{ text: says }}
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
            onAccessibilityAction={(e) =>
              onPin({ id, by: e.nativeEvent.actionName === 'increment' ? 1 : -1, held: false })
            }
          >
            {face}
          </View>
        ) : (
          <View style={PIN}>{face}</View>
        )}
      </Animated.View>
    )
  })
}

/** What the line hangs on, pulled up and down with a finger. */
function Handle({
  aim,
  price,
  at,
  box,
  heightOf,
  priceAt,
}: {
  aim: PlotOf['aim']
  price: PlotOf['price']
  at: Part
  /** Where the graph is on the screen. */
  box: () => number
  heightOf: (usd: number) => number
  priceAt: (y: number) => number | undefined
}) {
  const is = useAim(aim)
  // It says its price until it has faded.
  const last = useRef<Aim>(undefined)
  if (is) last.current = is
  const says = asSaid(price, last.current?.to ?? 0)
  const from = useRef({ top: 0, under: 0 })
  const lets = () => {
    sheet.now?.hold(false)
    const is = aim.get()
    if (is) aim.set({ ...is, held: false })
  }
  const pull = {
    onStartShouldSetResponder: () => !!is,
    onResponderGrant({ nativeEvent: { pageY } }: GestureResponderEvent) {
      const now = aim.get()
      if (!now) return
      sheet.now?.hold(true)
      const top = box()
      from.current = { top, under: pageY - top - heightOf(now.to) }
      navigator.vibrate(3)
      aim.set({ ...now, held: true })
    },
    onResponderMove({ nativeEvent: { pageY } }: GestureResponderEvent) {
      const to = priceAt(pageY - from.current.top - from.current.under)
      if (to !== undefined) moveTo(aim, to, true)
    },
    onResponderTerminationRequest: () => false,
    onResponderRelease: lets,
    onResponderTerminate: lets,
  }
  return (
    <Animated.View
      pointerEvents={is ? 'box-none' : 'none'}
      style={[RING, { opacity: at.shows, transform: [{ translateY: at.y }] }]}
    >
      <View
        style={KNOB}
        {...pull}
        accessible={!!is}
        accessibilityRole="adjustable"
        accessibilityLabel={t`The price to tell you at`}
        accessibilityValue={{ text: says }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) =>
          void pressAim(aim, e.nativeEvent.actionName === 'increment' ? 'ArrowUp' : 'ArrowDown')
        }
      >
        <div className="gr-aim" data-pulled={is?.held || undefined}>
          <span>
            <i />
            {says}
          </span>
        </div>
      </View>
    </Animated.View>
  )
}

const nothing = () => {}
const REST = { at: 0, speed: 0, apart: 0, holds: undefined }
const isDark = (n: Node): boolean => (n.up ? isDark(n.up) : n.props['data-theme'] === 'dark')
const FADES: ViewStyle = { position: 'absolute', top: 0, bottom: 0, left: 0, width: 26 }
const DOT: ViewStyle = { position: 'absolute', top: 0, left: 0, width: 0, height: 0 }
/** As high as nothing, so it's put where its middle is. */
const RING: ViewStyle = { position: 'absolute', top: 0, right: 0, left: 0, height: 0 }
const KNOB: ViewStyle = { position: 'absolute', top: -24, right: 8, height: 48, justifyContent: 'center' }
const PIN: ViewStyle = { position: 'absolute', top: -22, left: 8, height: 44, justifyContent: 'center' }
const TAG: ViewStyle = { position: 'absolute', top: 0, left: 0, right: 0, height: 0 }
