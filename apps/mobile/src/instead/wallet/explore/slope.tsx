/**
 * The market of a day on one falling line, drawn by the phone. Where everything hangs is worked out by the website's own
 * file. Only the drawing is done here, and what a finger moves is moved without asking the page.
 */
import { t } from '@lingui/core/macro'
import {
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  Animated,
  type GestureResponderEvent,
  type HostInstance,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native'
import Svg, { Defs, G, LinearGradient, Path, Stop } from 'react-native-svg'
import {
  between,
  drawnOf,
  flatIn,
  type Hung,
  nearest,
  type Slope,
  slopeOf,
} from '../../../../../../packages/ui/src/wallet/explore/slope.ts'
import {
  BENDS,
  NEAR,
  type SlopeProps,
  short,
} from '../../../../../../packages/ui/src/wallet/explore/slope.tsx'
import { ThingLogo } from '../../../../../../packages/ui/src/wallet/thing.tsx'
import { nameOf } from '../../../../../../packages/ui/src/wallet/thing-names.ts'
import { useInk } from '../../../draw/ink.ts'
import { isStill } from '../../../draw/moves.tsx'
import { sheet } from '../../../draw/sheet.ts'

export const SlopeLine = (props: SlopeProps) => (
  <div className="ex-slope" data-hold={props.held ? true : undefined}>
    <Drawing {...props} />
  </div>
)

/** This far, and it's either going along the line or down the page. */
const SURE = 7
/** The waves are handed over a few at a time: as many strengths as an eye can tell apart, and quicker to bend. */
const AT_ONCE = 3
const drawing = (s: Slope) => {
  const { line, waves } = drawnOf(s)
  const lots = Array.from({ length: Math.ceil(waves.length / AT_ONCE) }, (_, i) => {
    const some = waves.slice(i * AT_ONCE, (i + 1) * AT_ONCE)
    return { d: some.map((w) => w.d).join(''), pale: some.reduce((n, w) => n + w.pale, 0) / some.length }
  })
  return { line, lots, zero: `M0 ${s.zero.toFixed(1)}H${s.w}` }
}

function Drawing({ list, held, onHold, onOpen }: SlopeProps) {
  const { ink } = useInk()
  const id = `ink${useId().replace(/\W/g, '')}`
  const box = useRef<HostInstance>(null)
  const [size, setSize] = useState<[number, number]>()
  const measure = useCallback(() => {
    const { width, height } = box.current?.getBoundingClientRect() ?? { width: 0, height: 0 }
    if (width) setSize((was) => (was?.[0] === width && was[1] === height ? was : [width, height]))
  }, [])
  useLayoutEffect(measure, [measure])
  const to = useMemo(() => size && (list ? slopeOf(list, ...size) : flatIn(...size)), [list, size])

  const now = useRef<Slope>(undefined)
  const line = useRef<Path>(null)
  const zero = useRef<Path>(null)
  const lots = useRef(new Map<number, Path>())
  const [places] = useState(() => new Map<string, Place>())
  const placeOf = (name: string, at: Hung) => {
    const has = places.get(name) ?? {
      x: new Animated.Value(at.x, { useNativeDriver: true }),
      y: new Animated.Value(at.y, { useNativeDriver: true }),
    }
    places.set(name, has)
    return has
  }

  /** The paths as they stand. While they bend, they're handed to the phone directly. */
  const rests = useMemo(() => to && drawing(to), [to])
  useLayoutEffect(() => {
    if (!to) return
    const stand = (s: Slope) => {
      for (const [name, at] of Object.entries(s.at)) {
        const it = places.get(name)
        it?.x.setValue(at.x)
        it?.y.setValue(at.y)
      }
    }
    // The first one with logos on it comes up from the flat line they were waiting on.
    const waited = !now.current || !Object.keys(now.current.at).length
    const was = list && (waited || now.current?.w !== to.w) ? slopeOf(list, to.w, to.h, true) : now.current
    if (!was || isStill()) {
      now.current = to
      stand(to)
      // What was drawn for the first time only hears where it is once it's there.
      const frame = requestAnimationFrame(() => stand(to))
      return () => cancelAnimationFrame(frame)
    }
    const put = (s: Slope) => {
      now.current = s
      const d = drawing(s)
      line.current?.setNativeProps({ d: d.line })
      zero.current?.setNativeProps({ d: d.zero })
      for (const [i, lot] of d.lots.entries()) lots.current.get(i)?.setNativeProps({ d: lot.d })
      stand(s)
    }
    put(was)
    const start = performance.now()
    let frame = requestAnimationFrame(function step(time) {
      const part = Math.min(1, Math.max(0, time - start) / BENDS)
      put(part < 1 ? between(was, to, 1 - (1 - part) ** 4) : to)
      if (part < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [to, list, places])

  const thing = (name: string | undefined) => list?.find(([it]) => it.id === name)?.[0]
  const hold = (next: string | undefined) => {
    if (next === held) return
    if (next) navigator.vibrate(5)
    onHold(next)
  }
  const began = useRef({ x: 0, y: 0, left: 0, going: undefined as 'along' | 'down' | undefined })
  useEffect(() => () => sheet.now?.hold(false), [])
  const hand = {
    onStartShouldSetResponder: () => true,
    onResponderGrant({ nativeEvent: { pageX: x, pageY: y } }: GestureResponderEvent) {
      const left = box.current?.getBoundingClientRect().left ?? 0
      began.current = { x, y, left, going: undefined }
    },
    onResponderMove({ nativeEvent: { pageX: x, pageY: y } }: GestureResponderEvent) {
      const b = began.current
      const [across, down] = [Math.abs(x - b.x), Math.abs(y - b.y)]
      if (!b.going && Math.max(across, down) > SURE) {
        b.going = across >= down ? 'along' : 'down'
        if (b.going === 'along') sheet.now?.hold(true)
      }
      if (b.going === 'along' && to) hold(nearest(to, x - b.left)?.id)
    },
    onResponderTerminationRequest: () => began.current.going !== 'along',
    onResponderRelease({ nativeEvent: { pageX: x } }: GestureResponderEvent) {
      sheet.now?.hold(false)
      const b = began.current
      if (b.going || !to) return
      const hit = nearest(to, x - b.left, true)
      const one = hit && hit.far < NEAR ? thing(hit.id) : undefined
      if (one) onOpen(one)
    },
    onResponderTerminate: () => sheet.now?.hold(false),
  }
  const place = list?.findIndex(([it]) => it.id === held) ?? -1
  const on = list?.[place]
  const step = (by: number) => {
    if (list) hold(list[Math.max(0, Math.min(list.length - 1, place + by))]?.[0].id)
  }

  return (
    <View
      ref={box}
      onLayout={measure}
      style={StyleSheet.absoluteFill}
      {...(list && {
        ...hand,
        accessible: true,
        accessibilityRole: 'adjustable',
        accessibilityLabel: t`Everything by how far it moved`,
        accessibilityValue: { text: on ? `${nameOf(on[0])}, ${short(on[1])}` : '' },
        accessibilityActions: [{ name: 'increment' }, { name: 'decrement' }, { name: 'activate' }],
        onAccessibilityAction: ({ nativeEvent: { actionName: does } }) =>
          does === 'activate' ? on && onOpen(on[0]) : step(does === 'increment' ? 1 : -1),
      })}
    >
      {rests && to && (
        <Svg width={to.w} height={to.h} style={StyleSheet.absoluteFill} pointerEvents="none">
          <Defs>
            <LinearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={to.w} y2="0">
              {to.tints.map(([at, tint]) => (
                <Stop key={at} offset={at.toFixed(3)} stopColor={tint} />
              ))}
            </LinearGradient>
          </Defs>
          <G fill="none" stroke={list ? `url(#${id})` : ink('--color-faint')} strokeWidth={1}>
            {rests.lots.map(({ d, pale }, i) => (
              <Path
                // biome-ignore lint/suspicious/noArrayIndexKey: they never change places
                key={i}
                ref={(el) => {
                  if (el) lots.current.set(i, el)
                  else lots.current.delete(i)
                }}
                {...{ d, strokeOpacity: pale }}
              />
            ))}
          </G>
          <Path
            ref={zero}
            d={rests.zero}
            {...{ fill: 'none', stroke: ink('--color-faint'), strokeWidth: 1.4 }}
            {...{ strokeDasharray: [1.5, 5], strokeLinecap: 'round' }}
          />
          <Path
            ref={line}
            d={rests.line}
            {...{ fill: 'none', stroke: ink('--color-ink'), strokeWidth: 2.6 }}
            {...{ strokeLinecap: 'round', strokeLinejoin: 'round' }}
          />
        </Svg>
      )}
      {to &&
        list?.map(([it, by]) => {
          const at = to.at[it.id]
          if (!at) return null
          const { x, y } = placeOf(it.id, at)
          const mine = it.id === held
          return (
            <Animated.View
              key={it.id}
              pointerEvents="none"
              style={[
                HUNG,
                { zIndex: mine ? 3 : at.big ? 2 : 1, transform: [{ translateX: x }, { translateY: y }] },
              ]}
            >
              {at.big && !held && (
                <View style={SAYS}>
                  <span className="ex-by" data-tone={by > 0 ? 'in' : by < 0 ? 'out' : undefined}>
                    {short(by)}
                  </span>
                </View>
              )}
              <Grows to={mine ? 1.5 : !at.big ? 0.22 : held ? 0.72 : 1}>
                <span className="ex-hung">
                  <ThingLogo of={it} plain />
                </span>
              </Grows>
            </Animated.View>
          )
        })}
    </View>
  )
}
interface Place {
  x: Animated.Value
  y: Animated.Value
}
const HUNG: ViewStyle = { position: 'absolute', top: 0, left: 0, width: 0, height: 0 }
/** Over it, and wider than any of them, so its middle is the logo's. */
const SAYS: ViewStyle = { position: 'absolute', left: -40, width: 80, bottom: 21 }
const LOGO: ViewStyle = { position: 'absolute', top: -17, left: -17, width: 34, height: 34 }

/** Under a finger it comes forward, and the others make room. */
function Grows({ to, children }: { to: number; children: ReactNode }) {
  const [at] = useState(() => new Animated.Value(to, { useNativeDriver: true }))
  useEffect(() => {
    if (isStill()) return at.setValue(to)
    const run = Animated.spring(at, {
      toValue: to,
      stiffness: 320,
      damping: 22,
      mass: 1,
      useNativeDriver: true,
    })
    run.start()
    return () => run.stop()
  }, [at, to])
  return <Animated.View style={[LOGO, { transform: [{ scale: at }] }]}>{children}</Animated.View>
}
