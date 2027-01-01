/**
 * How the app opens. The phone shows our ring on our yellow while it starts, and this takes over on the same spot, with
 * the same picture. On a first visit it glides to its place on the page and unfolds there. With a wallet it's drawn as
 * the two wires it's woven from, so it stays sharp, and they go through its middle to their money.
 */
import * as Splash from 'expo-splash-screen'
import { useEffect, useState } from 'react'
import { Animated, Easing, Image, StyleSheet, useWindowDimensions } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import tokens from '../../../packages/tokens/tokens.json'
import {
  DARK,
  drawn,
  drawnOver,
  ICON,
  LIES,
  OTHER,
  placed,
  RING,
  SMALL,
  tube,
  WHITE,
} from '../../../packages/ui/src/wallet/gate/lines.ts'
import { isStill } from './draw/moves.tsx'

/** The mark in `splash.png` is this wide on both phones, with its room. `app.config.ts` says the same. */
const WIDE = 120
/** As if that picture were 64 across, and the ring in it 19.4. In `lines.ts` it's `SMALL`. */
const ONE = (WIDE / 64) * (19.4 / SMALL)
const THICK = ICON * SMALL
/** In the picture it's turned by this much, and a little smaller than the page draws it. */
const [TURNED, SMALLER] = [12, 0.752 / ((2 * 1.24 + ICON) * (19.4 / 64))]
const [RING_IN_IT, OTHER_IN_IT] = [RING, OTHER].map((l) =>
  placed(l, SMALL * SMALLER, (TURNED * Math.PI) / 180),
) as [typeof RING, typeof RING]
/** What's inside both lines, so the way through has the shape of the mark. */
const MIDDLE = RING_IN_IT.map(([x, y], i) => {
  const [p, q] = OTHER_IN_IT[i] ?? [x, y]
  return Math.hypot(x - 150, y - 150) < Math.hypot(p - 150, q - 150) ? ([x, y] as const) : ([p, q] as const)
})
const WAY = drawn(MIDDLE)
const WIRES = [
  ...tube(THICK * SMALLER, WHITE).map((l) => ({ ...l, end: 'round' as const, d: drawn(OTHER_IN_IT) })),
  ...tube(THICK * SMALLER, DARK).map((l) => ({ ...l, end: 'round' as const, d: drawn(RING_IN_IT) })),
  ...tube(THICK * SMALLER, WHITE).map((l, k) => ({
    ...l,
    end: 'butt' as const,
    d: drawnOver({ b: OTHER_IN_IT, woven: SMALL * SMALLER, tight: 1, thick: THICK * SMALLER }, 1, k),
  })),
]
/** The narrowest it is in there, as a part of the mark's own width. */
const NARROW = (0.76 * SMALL - THICK / 2) * SMALLER * ONE
const THROUGH = 620
/** A page this late says itself what's wrong. */
const LONGEST = 4_000

interface Place {
  left: number
  top: number
  width: number
  height: number
}
let known: (() => void) | undefined
let isOver = false
/** It's still over the page, so nothing under it has to make an entrance of its own. */
export const isOpening = () => !isOver
let isKnown = false
/** The first page is there, with what was last known. */
export function opened() {
  if (isKnown) return
  isKnown = true
  if (known) known()
  else void Splash.hideAsync()
}

/** From the picture to the wires, in the first part of the way. */
const SOON = [0, 0.22]
const turns = (at: Animated.Value, from: number, to: number) =>
  at.interpolate({ inputRange: SOON, outputRange: [from, to], extrapolate: 'clamp' })

/** The ring as the phone itself showed it. */
const Shown = () => (
  <Image source={require('../assets/splash.png')} fadeDuration={0} style={{ width: WIDE, height: WIDE }} />
)

export function Opening({ dark }: { dark: boolean }) {
  const { width, height } = useWindowDimensions()
  const [at] = useState(() => new Animated.Value(0))
  /** Where it goes. A place on the page, or through it. */
  const [to, setTo] = useState<Place | 'through'>()
  const [gone, setGone] = useState(false)
  useEffect(() => {
    if (gone) isOver = true
  }, [gone])
  useEffect(() => {
    const since = Date.now()
    let next = 0
    known = () => {
      // Its code can come a moment after what it says. Until the page itself is there, the mark stays where it is.
      const there = !!document.querySelector('.gt') || !!document.querySelector('.sc-field')
      if (!there && Date.now() - since < LONGEST) {
        void Splash.hideAsync()
        next = requestAnimationFrame(() => known?.())
        return
      }
      const unfolds = document.querySelector('.gt[data-unfolds]')
      const mark = unfolds?.querySelector('.told') ?? unfolds?.querySelector('.fg')
      const place = mark?.getBoundingClientRect()
      setTo(place?.width ? place : 'through')
      void Splash.hideAsync()
    }
    if (isKnown) known()
    return () => {
      known = undefined
      cancelAnimationFrame(next)
    }
  }, [])
  useEffect(() => {
    if (!to) return
    const ms = isStill() ? 160 : to === 'through' ? THROUGH : LIES - 20
    const easing = to === 'through' ? Easing.linear : Easing.bezier(0.3, 0, 0.1, 1)
    Animated.timing(at, { toValue: 1, duration: ms, easing, useNativeDriver: true }).start(() =>
      setGone(true),
    )
  }, [to, at])
  if (gone) return null
  const { light, dark: night } = tokens.inks.yellow
  const { field } = dark ? night : light
  const all = [StyleSheet.absoluteFill, { zIndex: 1 }]
  const [x, y] = [width / 2, height / 2]
  if (to !== 'through') {
    const goes = (from: number, until: number) =>
      at.interpolate({ inputRange: [0, 1], outputRange: [from, until] })
    // Where it lands, the page draws the same ring itself.
    const r = to
    return (
      <Animated.View pointerEvents="none" style={[all, { backgroundColor: field }]}>
        <Animated.View
          style={{
            ...{ position: 'absolute', left: x - WIDE / 2, top: y - WIDE / 2 },
            transform: [
              { translateX: goes(0, r ? r.left + r.width / 2 - x : 0) },
              { translateY: goes(0, r ? r.top + r.height / 2 - y : 0) },
              { scale: goes(1, r ? r.width / (300 * ONE) / SMALLER : 1) },
              { rotate: at.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${-TURNED}deg`] }) },
            ],
          }}
        >
          <Shown />
        </Animated.View>
      </Animated.View>
    )
  }
  if (isStill())
    return (
      <Animated.View
        pointerEvents="none"
        style={[
          all,
          { backgroundColor: field, opacity: at.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) },
        ]}
      />
    )
  // Once the narrowest of it has passed the corners, all of the screen is theirs.
  const far = (Math.hypot(x, y) / NARROW) * 1.05
  // Nothing at first, then faster and faster, as when you walk up to a door.
  const steps = Array.from({ length: 21 }, (_, i) => i / 20)
  const near = steps.map((p) => Math.exp(Math.log(far) * p ** 2.2))
  const [left, top] = [150 - x / ONE, 150 - y / ONE]
  const [w, h] = [width / ONE, height / ONE]
  return (
    <Animated.View
      pointerEvents="none"
      style={[all, { transform: [{ scale: at.interpolate({ inputRange: steps, outputRange: near }) }] }]}
    >
      <Svg width={width} height={height} viewBox={`${left} ${top} ${w} ${h}`}>
        <Path d={`M${left} ${top}h${w}v${h}h${-w}Z${WAY}`} fill={field} fillRule="evenodd" />
      </Svg>
      {/* What's behind it comes to be seen in the middle first. */}
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { opacity: at.interpolate({ inputRange: [0, 0.32], outputRange: [1, 0], extrapolate: 'clamp' }) },
        ]}
      >
        <Svg width={width} height={height} viewBox={`${left} ${top} ${w} ${h}`}>
          <Path d={WAY} fill={field} />
        </Svg>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: turns(at, 0, 1) }]}>
        <Svg width={width} height={height} viewBox={`${left} ${top} ${w} ${h}`}>
          {WIRES.map(({ isSeen, end, ...wire }, i) =>
            isSeen ? (
              // biome-ignore lint/suspicious/noArrayIndexKey: they never change places
              <Path key={i} {...wire} fill="none" strokeLinejoin="round" strokeLinecap={end} />
            ) : null,
          )}
        </Svg>
      </Animated.View>
      <Animated.View
        style={{
          ...{ position: 'absolute', left: x - WIDE / 2, top: y - WIDE / 2 },
          opacity: turns(at, 1, 0),
        }}
      >
        <Shown />
      </Animated.View>
    </Animated.View>
  )
}
