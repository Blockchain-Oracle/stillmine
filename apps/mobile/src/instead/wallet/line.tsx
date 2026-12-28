/**
 * The balance over time, drawn by the phone. Where the line goes, who stands on it and how it bends are worked out by the
 * website's own file: only the drawing is done here, and what a finger moves is moved without asking the page.
 */
import { t } from '@lingui/core/macro'
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  Animated,
  Easing,
  type GestureResponderEvent,
  type HostInstance,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native'
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg'
import { weaveOf } from '../../../../../packages/ui/src/wallet/face.tsx'
import {
  BENDS,
  between,
  DRAWS,
  heightAt,
  LANDED,
  type LineProps,
  pathsOf,
  type Shape,
  type Spot,
  Standing,
  shapeOf,
  type Touch,
  touched,
} from '../../../../../packages/ui/src/wallet/line.tsx'
import { through, useInk } from '../../draw/ink.ts'
import { isStill } from '../../draw/moves.tsx'
import { sheet } from '../../draw/sheet.ts'

export { valueAt } from '../../../../../packages/ui/src/wallet/line.tsx'
export type { Shape, Touch }

export const BalanceLine = (props: LineProps) => (
  <div className="hm-line">
    <Drawing {...props} />
  </div>
)

/** A number the phone moves by itself: setting it doesn't draw the page again. */
const number = (is = 0) => new Animated.Value(is, { useNativeDriver: true })
/** Points of the waves that are left out, at rest and while they bend. */
const [RESTS, MOVES] = [2, 5]
/** This far, and it's either going through the past or down the page. */
const SURE = 7
/** Someone who has the screen read to them goes through it in so many steps, and then it's today again. */
const [STEPS, READ_MS] = [12, 8_000]

function Drawing({ line, of, marks, says, onTouch, name, over }: LineProps) {
  const { ink, shape } = useInk()
  // Their colour and how strong they are is said where they stand: on Home's field, or on the paper of Earn.
  const woven = shape('path', 'hm-weave')
  const box = useRef<HostInstance>(null)
  const [size, setSize] = useState<[number, number]>()
  const measure = useCallback(() => {
    const { width, height } = box.current?.getBoundingClientRect() ?? { width: 0, height: 0 }
    if (width) setSize((was) => (was?.[0] === width && was[1] === height ? was : [width, height]))
  }, [])
  useLayoutEffect(measure, [measure])
  const to = useMemo(() => size && shapeOf(line, marks, ...size), [line, marks, size])
  const waves = useMemo(() => weaveOf(of), [of])
  const [wide = 0, high = 0] = size ?? []

  const now = useRef<Shape>(undefined)
  const finger = useRef<{ x: number; caught?: Spot | undefined }>(undefined)
  /** Without one there's only the engraving, and nothing stands on it. */
  const has = useRef(false)
  const path = useRef<Path>(null)
  const weave = useRef<Path>(null)
  const [is] = useState(() => ({
    x: number(),
    y: number(),
    dot: number(),
    veil: number(9999),
    rule: number(),
  }))
  const [faces] = useState(() => new Map<string, Stand>())
  const standOf = (m: Spot) => {
    const has = faces.get(m.id) ?? { x: number(m.x), y: number(m.y), scale: number(1), shows: number(1) }
    faces.set(m.id, has)
    return has
  }

  /** What a finger moves, and everything that goes along with the line. */
  const follow = useCallback(() => {
    const s = now.current
    if (!s) return
    const f = finger.current
    const at = f ? (f.caught?.x ?? f.x) : s.end
    is.x.setValue(at)
    is.y.setValue(f?.caught?.y ?? heightAt(s, at))
    // Somebody who paid just now stands where the dot would.
    const taken = f ? !!f.caught : s.spots.some((m) => !m.behind && s.end - m.x < 20)
    is.dot.setValue(has.current && !taken ? 1 : 0)
    is.veil.setValue(f ? at : 9999)
    is.rule.setValue(f ? 1 : 0)
    for (const m of s.spots) {
      const el = faces.get(m.id)
      if (!el) continue
      const near = f ? Math.max(0, 1 - Math.abs(m.x - f.x) / 46) : 0
      el.x.setValue(m.x)
      el.y.setValue(m.y)
      el.scale.setValue(1 + 0.75 * near * near)
      el.shows.setValue(m.behind > 2 ? 0 : f && m.x > at + 4 ? 0.3 : 1)
    }
  }, [is, faces])

  /** The paths as they stand. While they bend, they're handed to the phone directly. */
  const rests = useMemo(() => to && pathsOf(to, high, waves, RESTS), [to, high, waves])
  useLayoutEffect(() => {
    if (!to) return
    has.current = !!line
    const was = now.current
    const rest = () => {
      now.current = to
      follow()
    }
    if (!was || was.end !== to.end || isStill()) {
      rest()
      // What was drawn for the first time only hears where it is once it's there.
      const frame = requestAnimationFrame(follow)
      return () => cancelAnimationFrame(frame)
    }
    const start = performance.now()
    const put = (s: Shape, every: number) => {
      const d = pathsOf(s, high, waves, every)
      path.current?.setNativeProps({ d: d.line })
      weave.current?.setNativeProps({ d: d.weave })
    }
    put(was, MOVES)
    follow()
    let frame = requestAnimationFrame(function step(time) {
      const part = Math.min(1, Math.max(0, time - start) / BENDS)
      now.current = part < 1 ? between(was, to, 1 - (1 - part) ** 4) : to
      put(now.current, part < 1 ? MOVES : RESTS)
      follow()
      if (part < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [to, line, follow, high, waves])

  const due = useRef<{ touch: Touch | undefined }>(undefined)
  const put = (x: number | undefined) => {
    const on = x === undefined || !to || !line ? undefined : touched(to, line, x)
    if (on?.caught && on.caught.id !== finger.current?.caught?.id) navigator.vibrate(8)
    finger.current = on
    follow()
    // A finger is faster than the page can say what it's on, so only the last place of each frame is said.
    if (!due.current)
      requestAnimationFrame(() => {
        const last = due.current
        due.current = undefined
        if (last) onTouch(last.touch)
      })
    due.current = { touch: on?.touch }
  }

  const began = useRef({ x: 0, y: 0, left: 0, going: undefined as 'through' | 'down' | undefined })
  const ends = () => {
    began.current.going = undefined
    sheet.now?.hold(false)
    put(undefined)
  }
  useEffect(() => () => sheet.now?.hold(false), [])
  const hand = {
    onStartShouldSetResponder: () => true,
    onResponderGrant({ nativeEvent: { pageX: x, pageY: y } }: GestureResponderEvent) {
      const left = box.current?.getBoundingClientRect().left ?? 0
      began.current = { x, y, left, going: undefined }
      put(x - left)
    },
    onResponderMove({ nativeEvent: { pageX: x, pageY: y } }: GestureResponderEvent) {
      const b = began.current
      const [across, down] = [Math.abs(x - b.x), Math.abs(y - b.y)]
      if (!b.going && Math.max(across, down) > SURE) {
        b.going = across >= down ? 'through' : 'down'
        if (b.going === 'through') sheet.now?.hold(true)
        else put(undefined)
      }
      if (b.going !== 'down') put(x - b.left)
    },
    onResponderTerminationRequest: () => began.current.going !== 'through',
    onResponderRelease: ends,
    onResponderTerminate: ends,
  }
  const read = useRef<ReturnType<typeof setTimeout>>(undefined)
  const steps = (by: number) => {
    if (!to) return
    put((finger.current?.x ?? to.end) + (by * to.end) / STEPS)
    clearTimeout(read.current)
    read.current = setTimeout(() => put(undefined), READ_MS)
  }
  useEffect(() => () => clearTimeout(read.current), [])

  // The first time, it's drawn from left to right, and everyone lands as it gets to them.
  const there = !!line && !!to
  const [first, setFirst] = useState(!isStill())
  const [drawn] = useState(() => number(first ? 0 : 1))
  const [ended] = useState(() => number(first ? 0 : 1))
  useEffect(() => {
    if (!there || !first) return
    Animated.timing(drawn, { toValue: 1, duration: DRAWS, easing: WRITES, useNativeDriver: true }).start()
    Animated.timing(ended, { toValue: 1, duration: 300, delay: DRAWS - 100, useNativeDriver: true }).start()
    const id = setTimeout(() => setFirst(false), LANDED)
    return () => clearTimeout(id)
  }, [there, first, drawn, ended])

  const on = ink('--on')
  const off = Animated.subtract(1, drawn)
  const caught = finger.current?.caught?.id
  return (
    <View
      ref={box}
      onLayout={measure}
      style={StyleSheet.absoluteFill}
      {...(line && {
        ...hand,
        accessible: true,
        accessibilityRole: 'adjustable',
        accessibilityLabel: name ?? t`Your balance over time`,
        accessibilityValue: { text: says },
        accessibilityActions: [{ name: 'increment' }, { name: 'decrement' }],
        onAccessibilityAction: (e) => steps(e.nativeEvent.actionName === 'increment' ? 1 : -1),
      })}
    >
      {rests && (
        <Svg width={wide} height={high} style={StyleSheet.absoluteFill} pointerEvents="none">
          <Defs>
            <LinearGradient id="hm-fades" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={high}>
              <Stop offset="0.1" stopColor={woven.stroke} stopOpacity={woven.opacity} />
              <Stop offset="1" stopColor={woven.stroke} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Path ref={weave} d={rests.weave} fill="none" stroke="url(#hm-fades)" strokeWidth={woven.wide} />
        </Svg>
      )}
      {line && rests && (
        <>
          {/* One box uncovers it, and the line in it stands still. */}
          <Animated.View
            pointerEvents="none"
            style={[FILL, { transform: [{ translateX: Animated.multiply(off, -wide) }] }]}
          >
            <Animated.View style={[FILL, { transform: [{ translateX: Animated.multiply(off, wide) }] }]}>
              <Svg width={wide} height={high}>
                <Path
                  ref={path}
                  d={rests.line}
                  {...{ fill: 'none', stroke: on, strokeWidth: 2.5 }}
                  {...{ strokeLinecap: 'round', strokeLinejoin: 'round' }}
                />
              </Svg>
            </Animated.View>
          </Animated.View>
          {/* What comes after the finger goes pale. */}
          <View pointerEvents="none" style={FILL}>
            <Animated.View
              style={[
                FILL,
                { backgroundColor: ink('--ground'), opacity: 0.78, transform: [{ translateX: is.veil }] },
              ]}
            />
          </View>
          <Animated.View
            pointerEvents="none"
            style={[
              RULE,
              { backgroundColor: ink('--quiet'), opacity: is.rule, transform: [{ translateX: is.x }] },
            ]}
          />
        </>
      )}
      {line && to && over?.(to)}
      {to?.spots.map((m) => {
        const { x, y, scale, shows } = standOf(m)
        return (
          <Animated.View
            key={m.id}
            pointerEvents="none"
            style={{
              ...{ position: 'absolute', top: 0, left: 0, opacity: shows },
              zIndex: m.id === caught ? 50 : 20 - Math.min(m.behind, 9),
              transform: [{ translateX: x }, { translateY: y }, { scale }],
            }}
          >
            <Lands late={first ? (m.x / to.end) * DRAWS : undefined}>
              <span className="hm-stands">
                <Standing of={m} />
              </span>
            </Lands>
          </Animated.View>
        )
      })}
      {/* There before the line is, so it comes with it and never after it. */}
      {rests && (
        <Animated.View
          pointerEvents="none"
          style={{
            ...{ position: 'absolute', top: 0, left: 0, zIndex: 60 },
            opacity: Animated.multiply(is.dot, ended),
            transform: [{ translateX: is.x }, { translateY: is.y }],
          }}
        >
          <span className="hm-dot" />
        </Animated.View>
      )}
    </View>
  )
}
interface Stand {
  x: Animated.Value
  y: Animated.Value
  scale: Animated.Value
  shows: Animated.Value
}
const FILL: ViewStyle = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, overflow: 'hidden' }
const RULE: ViewStyle = { position: 'absolute', top: 0, bottom: 0, left: -0.5, width: 1 }
const WRITES = Easing.bezier(0.5, 0, 0.2, 1)
const LANDS = through([0, 0], [0.14, 0.35], [0.32, 0.86], [0.46, 1.05], [0.58, 1.03], [0.74, 0.99], [1, 1])

/** Comes down onto the line. `late`: how long after the line began. Missing for somebody who stood there already. */
function Lands({ late, children }: { late: number | undefined; children: ReactNode }) {
  const [at] = useState(() => number(late === undefined ? 1 : 0))
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as it comes
  useEffect(() => {
    if (late !== undefined)
      Animated.timing(at, {
        toValue: 1,
        duration: 600,
        delay: late,
        easing: LANDS,
        useNativeDriver: true,
      }).start()
  }, [])
  return (
    <Animated.View
      style={{
        opacity: at.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }),
        transform: [
          { translateY: at.interpolate({ inputRange: [0, 1], outputRange: [-46, 0] }) },
          { scale: at.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) },
        ],
      }}
    >
      {children}
    </Animated.View>
  )
}
