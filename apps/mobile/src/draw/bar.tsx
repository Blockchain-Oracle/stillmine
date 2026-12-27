/** What stays in sight under a page that scrolls. */
import { createContext, type ReactNode, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Animated, type HostInstance, type ViewStyle } from 'react-native'

/** `sinks`: how far it goes under the edge for as long as there's more to scroll. */
type Hold = (who: object, is: ReactNode | undefined, sinks?: number) => void
interface Holds {
  hold: Hold
  /** How much of the page it covers. */
  tall: number
}
export const Bar = createContext<Holds | undefined>(undefined)

type Held = { who: object; is: ReactNode; sinks: number } | undefined
/**
 * `scrolled` is how far the page is, of the `most` it goes. `settled`: what's asked for is also what's on screen, and the page has
 * made room for it.
 */
export function useHold(scrolled: Animated.Value, most: number) {
  const [now, set] = useState<Held>()
  const next = useRef<Held>(undefined)
  const hold = useCallback<Hold>((who, is, sinks = 0) => {
    const n = next.current
    // A new one may be there before the last has left.
    next.current = is !== undefined ? { who, is, sinks } : n?.who === who ? undefined : n
    set(next.current)
  }, [])
  const [tall, setTall] = useState(0)
  const box = useRef<HostInstance>(null)
  const measure = () => setTall(now ? Math.round(box.current?.getBoundingClientRect().height ?? 0) : 0)
  // Before it's painted, so nobody sees the page make room.
  useLayoutEffect(measure)
  const sinks = now?.sinks ?? 0
  // It comes up with the end of the page, so what's under the edge isn't out of reach. Also when it doesn't sink: a
  // phone leaves it where it last stood if nothing says where that is any more.
  const down = {
    transform: [
      {
        translateY: scrolled.interpolate({
          ...{ inputRange: [most - Math.max(1, sinks), most], outputRange: [sinks, 0], extrapolate: 'clamp' },
        }),
      },
    ],
  }
  const bar = now && (
    <Animated.View ref={box} pointerEvents="box-none" onLayout={measure} style={[UNDER, down]}>
      {now.is}
    </Animated.View>
  )
  const holds = useMemo(() => ({ hold, tall }), [hold, tall])
  return { bar, holds, settled: () => next.current === now && !!now === !!tall }
}
const UNDER: ViewStyle = { position: 'absolute', bottom: 0, start: 0, end: 0 }
