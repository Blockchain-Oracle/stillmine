/**
 * A page pulled down asks for all of it again. The wallet's own lines hang there like strings, bent to wherever the
 * finger holds them. Let go, they swing for as long as Stellar is being asked, and lie flat once the answer is there.
 *
 * An iPhone's own control isn't used: it only counts from 173 points, and not every hand's pull. An Android's page
 * doesn't come down at all, so that one has its own, in our colours.
 */
import { t } from '@lingui/core/macro'
import * as Haptics from 'expo-haptics'
import { type ReactNode, use, useCallback, useEffect, useRef, useState } from 'react'
import {
  AccessibilityInfo,
  Animated,
  Easing,
  type GestureResponderEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { askAgain } from '../../../../packages/ui/src/data.tsx'
import { isStill } from './moves.tsx'
import { Room } from './page.tsx'
import { isDeep } from './top.tsx'

const LINES = 7
const STEPS = 30
/** Milliseconds it swings for at least, or it would seem that nothing happened, and that the answer stays. */
const SWINGS = 900
const STAYS = 750
/** From here on letting go asks. A tick in the hand says so, and the strings stand out. */
const ENOUGH = 84
/** How far down the page stays while it asks. */
const HELD = 60
/** How wide a hold the finger has on the strings, as a part of the page. */
const HOLD = 0.24
/** How much of their room the strings take at the edges, where nobody pulls them. */
const REST = 0.22

type Is = 'pulled' | 'asks' | 'fresh' | 'not'
interface Strings {
  wide: number
  tall: number
  /** Where the finger is, from 0 to 1. */
  finger: number
  /** From held by the finger, 0, to swinging, 1. */
  swings: number
  /** How far they still swing. Flat is 0. */
  far: number
  /** Seconds. */
  at: number
}

export function drawn({ wide, tall, finger, swings, far, at }: Strings): string {
  let all = ''
  for (let i = 0; i < LINES; i++) {
    const part = (i + 1) / (LINES + 1)
    for (let n = 0; n <= STEPS; n++) {
      const x = n / STEPS
      const hold = Math.exp(-(((x - finger) / HOLD) ** 2))
      const held = tall * part * (REST + (1 - REST) * hold)
      // The same line seven times, each a little later than the one before: how every wallet's face is woven.
      const swung =
        tall / 2 + tall * 0.34 * far * Math.sin(9.5 * x - 5.2 * at + i * 0.42) * Math.sin(Math.PI * x)
      const y = held + (swung - held) * swings
      all += `${n ? 'L' : 'M'}${(x * wide).toFixed(1)} ${y.toFixed(1)}`
    }
  }
  return all
}

const OWN = Platform.OS === 'ios'
interface Pulls {
  /** It's the whole page that scrolls. */
  page: boolean
  /** There's something on it to ask for, which only its insides know. */
  on: boolean
  /** The colour behind the strings, and the letters' own where there's none. */
  field: string | undefined
  ink: string
  go: (y: number) => void
}
export function usePulled({ page, on, field, ink, go }: Pulls) {
  const { top } = use(Room)
  const { width } = useWindowDimensions()
  const [tall, setTall] = useState(0)
  const [is, setIs] = useState<Is>('pulled')
  const [finger, setFinger] = useState(0.5)
  const [d, setD] = useState('')
  const now = useRef({ tall: 0, finger: 0.5, held: false, is: 'pulled' as Is, began: 0, ended: 0 })
  Object.assign(now.current, { finger, is })

  const pull = useCallback(
    (y: number) => {
      const to = Math.max(0, Math.round(-y))
      if (!on || to === now.current.tall) return
      if (
        OWN &&
        now.current.is === 'pulled' &&
        to >= ENOUGH !== now.current.tall >= ENOUGH &&
        now.current.held
      )
        void Haptics.selectionAsync()
      now.current.tall = to
      setTall(to)
    },
    [on],
  )
  const hold = useCallback(
    (e: GestureResponderEvent) => {
      now.current.held = true
      if (on && now.current.is === 'pulled') setFinger(e.nativeEvent.pageX / width)
    },
    [on, width],
  )

  const still = isStill()
  // Held, they follow the finger. Swinging, they follow the clock.
  useEffect(() => {
    if (!tall) return
    if (is === 'pulled') return setD(drawn({ wide: width, tall, finger, swings: 0, far: 1, at: 0 }))
    if (still) return setD(drawn({ wide: width, tall, finger, swings: 1, far: 0, at: 0 }))
    let next = 0
    const step = () => {
      const { began, ended, tall, finger } = now.current
      const at = Date.now()
      const k = Math.min(1, (at - began) / 420)
      const flat = ended ? Math.min(1, (at - ended) / 260) : 0
      setD(
        drawn({
          ...{ wide: width, tall: Math.min(tall, HELD * 2), finger, at: (at - began) / 1000 },
          swings: 1 - (1 - k) ** 3,
          far: (1 - flat) ** 2,
        }),
      )
      if (flat < 1) next = requestAnimationFrame(step)
    }
    next = requestAnimationFrame(step)
    return () => cancelAnimationFrame(next)
  }, [tall, is, finger, width, still])

  const ask = async () => {
    now.current.began = Date.now()
    now.current.ended = 0
    setIs('asks')
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
    const [came] = await Promise.all([askAgain(), new Promise((done) => setTimeout(done, SWINGS))])
    now.current.ended = Date.now()
    setIs(came ? 'fresh' : 'not')
    AccessibilityInfo.announceForAccessibility(came ? t`Up to date` : t`Couldn’t reach Stellar`)
    void Haptics.selectionAsync()
    await new Promise((done) => setTimeout(done, STAYS))
    setOver(true)
  }
  /** Said, so the page may go back up. What's said goes with it. */
  const [over, setOver] = useState(false)
  useEffect(() => {
    if (!over || tall > 0) return
    setOver(false)
    setIs('pulled')
  }, [over, tall])

  const asking = is !== 'pulled' && !over
  const goes = useRef(go)
  goes.current = go
  // It stays down for as long as it asks, and goes up by itself, unless they've scrolled on meanwhile.
  useEffect(() => {
    if (OWN && now.current.tall) goes.current(asking ? -HELD : 0)
  }, [asking])
  const letGo = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    now.current.held = false
    if (on && is === 'pulled' && -e.nativeEvent.contentOffset.y >= ENOUGH) void ask()
  }
  const color = field ? (isDeep(field) ? '#ffffff' : '#111110') : ink
  const said = is === 'fresh' || is === 'not'
  return {
    pull,
    hold,
    letGo: OWN && page ? letGo : undefined,
    /** Kept until the page is back up. Taken away sooner, it would jump there. */
    room: OWN && page ? { top: is === 'pulled' ? 0 : HELD } : undefined,
    /** There from the start: put in later, it takes the page's place, and the page is made all over again. */
    control:
      !OWN && page ? (
        <RefreshControl
          enabled={on}
          refreshing={asking}
          onRefresh={() => void ask()}
          progressViewOffset={top}
          colors={[color]}
          progressBackgroundColor={field ?? (isDeep(toRgb(ink)) ? '#ffffff' : '#2a2a28')}
        />
      ) : undefined,
    strings: on && tall > 0 && (
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[AREA, { top, height: tall, opacity: Math.min(1, tall / 36) }]}
      >
        <Lies on={!said}>
          <Svg width={width} height={tall}>
            <Path
              d={d}
              fill="none"
              stroke={color}
              strokeWidth={1.2}
              strokeOpacity={is !== 'pulled' || tall >= ENOUGH ? 0.9 : 0.55}
            />
          </Svg>
        </Lies>
        {said && <Says ok={is === 'fresh'} color={color} />}
      </View>
    ),
  }
}
const AREA = { position: 'absolute', start: 0, end: 0, overflow: 'hidden' } as const

/** The strings go once they lie flat. */
function Lies({ on, children }: { on: boolean; children: ReactNode }) {
  const [seen] = useState(() => new Animated.Value(1))
  useEffect(() => {
    if (on) return seen.setValue(1)
    Animated.timing(seen, { toValue: 0, duration: 240, delay: 60, useNativeDriver: true }).start()
  }, [on, seen])
  return <Animated.View style={[StyleSheet.absoluteFill, { opacity: seen }]}>{children}</Animated.View>
}

/** Fresh, or not. The tick is drawn, as the strings were. */
function Says({ ok, color }: { ok: boolean; color: string }) {
  const [come] = useState(() => new Animated.Value(isStill() ? 1 : 0))
  useEffect(() => {
    Animated.timing(come, {
      ...{ toValue: 1, duration: 280, delay: 120, easing: Easing.out(Easing.cubic) },
      useNativeDriver: true,
    }).start()
  }, [come])
  const rise = come.interpolate({ inputRange: [0, 1], outputRange: [6, 0] })
  return (
    <Animated.View style={[SAYS, { opacity: come, transform: [{ translateY: rise }] }]}>
      <Svg width={18} height={18} viewBox="0 0 24 24">
        <Path
          d={ok ? 'M4.5 12.8 9.6 18 19.5 6.6' : 'M12 5v9m0 4.6v.1'}
          {...{
            stroke: color,
            strokeWidth: 2.6,
            fill: 'none',
            strokeLinecap: 'round',
            strokeLinejoin: 'round',
          }}
        />
      </Svg>
      <Text style={[WORDS, { color }]}>{ok ? t`Up to date` : t`Couldn’t reach Stellar`}</Text>
    </Animated.View>
  )
}
const SAYS: ViewStyle = {
  ...{ position: 'absolute', top: 0, bottom: 0, start: 0, end: 0, maxHeight: HELD },
  ...{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
}
const WORDS = { fontFamily: 'Host Grotesk', fontSize: 15, fontWeight: '600' } as const
/** The letters' colour as the page gives it may be written short. */
const toRgb = (c: string) =>
  /^#[\da-f]{6}/i.test(c)
    ? `rgb(${[1, 3, 5].map((i) => Number.parseInt(c.slice(i, i + 2), 16)).join(',')})`
    : c
