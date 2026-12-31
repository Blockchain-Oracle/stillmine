/** The few ways something moves here. Named in `look/phone.css`, and none of them when somebody asked for less. */
import {
  type ComponentProps,
  createContext,
  memo,
  type ReactNode,
  type RefObject,
  use,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  AccessibilityInfo,
  Animated,
  Easing,
  type HostInstance,
  type LayoutChangeEvent,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native'

let still = false
void AccessibilityInfo.isReduceMotionEnabled().then((is) => {
  still = is
})
AccessibilityInfo.addEventListener('reduceMotionChanged', (is) => {
  still = is
})
export const isStill = () => still
/** For photographs, which are only right once everything has arrived. */
export const beStill = () => {
  still = true
}

const PRESS = Easing.bezier(0.2, 0.8, 0.2, 1)
type Style = ComponentProps<typeof Animated.View>['style']
const WAYS: Record<
  string,
  {
    ms: number
    ease?: (n: number) => number
    /** `round`: from the start again. `back`: there and back. */
    again?: 'round' | 'back'
    /** It changes the room it takes, which the phone can't do by itself. */
    room?: true
    /** For somebody who asked for less movement: this too, because it says something. */
    always?: true
    is: (at: Animated.Value) => Style
  }
> = {
  in: {
    ms: 320,
    ease: PRESS,
    is: (at) => ({
      opacity: at,
      transform: [{ translateY: at.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
    }),
  },
  down: {
    ms: 260,
    ease: PRESS,
    is: (at) => ({
      opacity: at,
      transform: [{ translateY: at.interpolate({ inputRange: [0, 1], outputRange: [-6, 0] }) }],
    }),
  },
  comes: { ms: 220, is: (at) => ({ opacity: at }) },
  goes: { ms: 220, is: (at) => ({ opacity: at.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }) },
  dawns: {
    ms: 1800,
    is: (at) => ({ opacity: at.interpolate({ inputRange: [0, 1], outputRange: [0, 0.7] }) }),
  },
  follows: {
    ms: 760,
    ease: Easing.linear,
    is: (at) => ({ opacity: at.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0, 1] }) }),
  },
  rises: {
    ms: 1900,
    ease: Easing.bezier(0.2, 0.7, 0.2, 1),
    is: (at) => ({
      transform: [{ translateY: at.interpolate({ inputRange: [0, 1], outputRange: [116, 0] }) }],
    }),
  },
  breathes: {
    ms: 1100,
    ease: Easing.inOut(Easing.ease),
    again: 'back',
    is: (at) => ({ opacity: at.interpolate({ inputRange: [0, 1], outputRange: [1, 0.65] }) }),
  },
  spins: {
    ms: 1000,
    ease: Easing.linear,
    again: 'round',
    always: true,
    is: (at) => ({
      transform: [{ rotate: at.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }],
    }),
  },
  pops: {
    ms: 360,
    ease: Easing.out(Easing.back(1.4)),
    is: (at) => ({ transform: [{ scale: at }] }),
  },
  /** A ticket out of its slot, line by line. */
  prints: {
    ms: 620,
    ease: (n) => Math.floor(n * 9) / 9,
    is: (at) => ({
      transform: [{ translateY: at.interpolate({ inputRange: [0, 1], outputRange: [-60, 0] }) }],
    }),
  },
  opens: {
    ms: 420,
    ease: PRESS,
    room: true,
    is: (at) => ({ opacity: at, height: at.interpolate({ inputRange: [0, 1], outputRange: [0, 64] }) }),
  },
  closes: {
    ms: 420,
    ease: PRESS,
    room: true,
    is: (at) => ({ height: at.interpolate({ inputRange: [0, 1], outputRange: [64, 0] }) }),
  },
}

export function Moves({
  how,
  onEnd,
  style,
  ...rest
}: ComponentProps<typeof Animated.View> & { how: string | undefined; onEnd?: (() => void) | undefined }) {
  const [at] = useState(() => new Animated.Value(0))
  const began = useRef(false)
  const way = how ? WAYS[how] : undefined
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as it comes on screen, and again when it's to leave
  useEffect(() => {
    // Back at the start while it isn't seen, so the next time doesn't open with a flash of how it ended.
    if (!way) return began.current ? at.setValue(0) : undefined
    // It starts at nought by itself. Saying so again would put what's only half drawn on screen.
    if (began.current) at.setValue(0)
    began.current = true
    if (still && !way.always) {
      at.setValue(way.again ? 0 : 1)
      return onEnd?.()
    }
    const to = (toValue: number) =>
      Animated.timing(at, {
        ...{ toValue, duration: way.ms, easing: way.ease ?? Easing.ease },
        useNativeDriver: !way.room,
      })
    const run =
      way.again === 'round'
        ? Animated.loop(to(1))
        : way.again === 'back'
          ? Animated.loop(Animated.sequence([to(1), to(0)]))
          : to(1)
    // Once the page it's on is there. Laying that out can take as long as the whole movement.
    const next = requestAnimationFrame(() => run.start(({ finished }) => finished && onEnd?.()))
    return () => {
      cancelAnimationFrame(next)
      run.stop()
    }
  }, [how])
  return <Animated.View {...rest} style={[style, way ? way.is(at) : began.current && after(at, style)]} />
}
/**
 * The phone moves it by itself and keeps what it last showed, whatever the page says from then on. So when a movement is
 * taken away, how much is seen of it goes the same way in: words that should have left stood under the new ones.
 */
const after = (at: Animated.Value, style: unknown) => {
  const { opacity = 1 } = (StyleSheet.flatten(style as ViewStyle) ?? {}) as { opacity?: number }
  return { opacity: at.interpolate({ inputRange: [0, 1], outputRange: [opacity, opacity] }) }
}

/** As high as it wants to be. In a box that's still closed it would shrink with it, and its height is asked for then. */
const FREE = { position: 'absolute', top: 0, left: 0, right: 0 } as const
/** Its room opens and closes, so what stands under it never jumps. Once it's open it's as high as what's in it. */
export function Opening({
  open,
  style,
  children,
  ...rest
}: Omit<ComponentProps<typeof Animated.View>, 'children'> & { open: boolean; children: ReactNode }) {
  const [high] = useState(() => new Animated.Value(0))
  const [was, setWas] = useState(open)
  const [moves, setMoves] = useState(false)
  const inside = useRef<HostInstance>(null)
  if (was !== open) {
    setWas(open)
    setMoves(!still)
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: `moves` begins with `open`, and its end asks for nothing
  useLayoutEffect(() => {
    if (!moves) return
    const full = inside.current?.getBoundingClientRect().height ?? 0
    high.setValue(open ? 0 : full)
    const run = Animated.timing(high, {
      ...{ toValue: open ? full : 0, duration: 320, easing: PRESS },
      // It changes the room it takes, which the phone can't do by itself.
      useNativeDriver: false,
    })
    const next = requestAnimationFrame(() => run.start(({ finished }) => finished && setMoves(false)))
    return () => {
      cancelAnimationFrame(next)
      run.stop()
    }
  }, [open])
  return (
    <Animated.View {...rest} style={[style, { height: moves ? high : open ? 'auto' : 0 }]}>
      <View ref={inside} style={moves || !open ? FREE : undefined}>
        {children}
      </View>
    </Animated.View>
  )
}

/** What's on its way now. `look/phone.mjs` waits for it, as a finger does. */
export const going = new Set<object>()
const SOFTLY = Easing.bezier(0.22, 1, 0.36, 1)
/** Taller or lower by less than this isn't worth a movement. */
const HARDLY = 8
/** How it gets there: softly, or line by line like paper out of a printer. */
const GOES = {
  grows: { duration: 380, easing: SOFTLY },
  printed: { duration: 560, easing: (n: number) => Math.floor(n * 11) / 11 },
}
export type Growing = keyof typeof GOES
export const isGrowing = (how: string | undefined): how is Growing => !!how && Object.hasOwn(GOES, how)
/**
 * Something at the bottom of the page that's sometimes a lot taller. It's as tall as it's going to be at once, and the
 * phone moves it up from where its top was, or down. What it's made of goes on under it, so nothing is seen there.
 */
export function Grows({
  how,
  view,
  style,
  onLayout,
  children,
}: {
  how: Growing
  view: RefObject<HostInstance | null>
  style: StyleProp<ViewStyle>
  onLayout: ((e: LayoutChangeEvent) => void) | undefined
  children: ReactNode
}) {
  // A new one for each movement, so it's put on the screen together with what's new in the box. Set by itself, the phone
  // moved what was in there before.
  const [by, setBy] = useState<Animated.Value>()
  const goes = useMemo(() => by && { transform: [{ translateY: by }] }, [by])
  const was = useRef(0)
  const read = () => {
    const tall = view.current?.getBoundingClientRect().height ?? 0
    const from = was.current
    if (!tall || Math.abs(tall - from) < HARDLY) return
    was.current = tall
    if (!from || still) return
    setBy(new Animated.Value(tall - from, { useNativeDriver: true }))
  }
  // Before it's painted, or it would be seen tall for a moment first.
  useLayoutEffect(read)
  // One picture later it stands there, and goes.
  useLayoutEffect(() => {
    if (!by) return
    const move = Animated.timing(by, { toValue: 0, ...GOES[how], useNativeDriver: true })
    going.add(move)
    const next = requestAnimationFrame(() => move.start(() => going.delete(move)))
    return () => {
      cancelAnimationFrame(next)
      move.stop()
      going.delete(move)
    }
  }, [by, how])
  const under = StyleSheet.flatten(style)?.backgroundColor
  const inside = (
    <View ref={view} pointerEvents="box-none" onLayout={(e) => [read(), onLayout?.(e)]} style={style}>
      <View pointerEvents="none" style={[UNDER, { backgroundColor: under }]} />
      {children}
    </View>
  )
  return (
    <Inside value={inside}>
      <Goes style={goes} />
    </Inside>
  )
}
/**
 * What moves, and nothing else. It's never drawn again: what changes is in the box inside it. Drawn again halfway, it
 * would be told where it stood then, and could be left there, with its buttons elsewhere.
 */
const Goes = memo(({ style }: { style: ComponentProps<typeof Animated.View>['style'] }) => (
  <Animated.View pointerEvents="box-none" style={style}>
    <In />
  </Animated.View>
))
const Inside = createContext<ReactNode>(null)
const In = () => use(Inside)
const UNDER: ViewStyle = { position: 'absolute', top: '100%', left: 0, right: 0, height: 900 }

/** The pill under a row of words. It's as wide as one of them, and goes over when another is picked. */
export function Slides({ style, ...rest }: ComponentProps<typeof Animated.View>) {
  const { transform, ...box } = (StyleSheet.flatten(style as ViewStyle) ?? {}) as ViewStyle
  const by = (transform as { translateX?: string | number }[] | undefined)?.[0]?.translateX ?? '0'
  // Under the first word it's moved by nothing at all, so only its width says which of the two it is.
  return typeof by === 'number' && typeof box.width === 'number' ? (
    <Reaches {...{ ...rest, box }} to={by} wide={box.width} />
  ) : (
    <Steps {...{ ...rest, box }} to={typeof by === 'number' ? 0 : Number.parseFloat(by) / 100} />
  )
}
type Pill = ComponentProps<typeof Animated.View> & { box: ViewStyle; to: number }
/** Words that aren't as wide as each other: it goes to where the next one stands, and becomes as wide as that. */
function Reaches({ box, to, wide, ...rest }: Pill & { wide: number }) {
  const [x] = useState(() => new Animated.Value(to))
  const [w] = useState(() => new Animated.Value(wide))
  const stood = useRef(wide)
  useLayoutEffect(() => {
    // The first time it's simply there. It has nowhere to come from.
    if (still || !stood.current) {
      stood.current = wide
      x.setValue(to)
      return w.setValue(wide)
    }
    stood.current = wide
    const go = (one: Animated.Value, toValue: number) =>
      Animated.timing(one, { toValue, duration: 380, easing: SLIDES, useNativeDriver: false })
    const run = Animated.parallel([go(x, to), go(w, wide)])
    run.start()
    return () => run.stop()
  }, [to, wide, x, w])
  return <Animated.View {...rest} style={[box, { width: w, transform: [{ translateX: x }] }]} />
}
/** Words that are all as wide as it is. */
function Steps({ box, to, ...rest }: Pill) {
  const [at] = useState(() => new Animated.Value(to, { useNativeDriver: true }))
  const [wide, setWide] = useState(0)
  const stood = useRef(to)
  useLayoutEffect(() => {
    if (stood.current === to) return
    stood.current = to
    if (still) return at.setValue(to)
    const run = Animated.timing(at, { toValue: to, duration: 380, easing: SLIDES, useNativeDriver: true })
    run.start()
    return () => run.stop()
  }, [to, at])
  return (
    <Animated.View
      {...rest}
      onLayout={(e) => setWide(e.nativeEvent.layout.width)}
      // How wide it is, is only known once it's there. Until then it stands under its word by itself.
      style={[box, { transform: [{ translateX: wide ? Animated.multiply(at, wide) : `${to * 100}%` }] }]}
    />
  )
}
const SLIDES = Easing.bezier(0.34, 1.16, 0.5, 1)
