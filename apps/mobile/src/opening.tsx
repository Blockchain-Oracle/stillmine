/**
 * How the app opens. The phone shows our mark on our yellow while it starts, and this takes over on the same spot. On a
 * first visit the mark glides to its place on the page and unfolds there. With a wallet its middle opens, and they go
 * through it to their money.
 */
import * as Splash from 'expo-splash-screen'
import { useEffect, useState } from 'react'
import { Animated, Easing, StyleSheet, useWindowDimensions } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import tokens from '../../../packages/tokens/tokens.json'
import { drawn, LIES, OTHER, placed, RING, SMALL } from '../../../packages/ui/src/wallet/gate/lines.ts'
import { isStill } from './draw/moves.tsx'

/** The mark in `splash.png` is this wide on both phones, with its room. `app.config.ts` says the same. */
const WIDE = 120
/** That picture is 64 across, and the ring in it 19.4. In `lines.ts` it's `SMALL`. */
const ONE = (WIDE / 64) * (19.4 / SMALL)
const THICK = (4.6 / 19.4) * SMALL
/** What's inside both lines, so the way through has the shape of the mark. */
const MIDDLE = placed(RING, SMALL).map(([x, y], i) => {
  const [p, q] = placed(OTHER, SMALL)[i] ?? [x, y]
  return Math.hypot(x - 150, y - 150) < Math.hypot(p - 150, q - 150) ? ([x, y] as const) : ([p, q] as const)
})
const [ONE_LINE, OTHER_LINE, WAY] = [placed(RING, SMALL), placed(OTHER, SMALL), MIDDLE].map((l) => drawn(l))
/** The narrowest it is in there, as a part of the mark's own width. */
const NARROW = (0.76 * SMALL - THICK / 2) * ONE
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
  const { field, 'field-ink': ink } = dark ? night : light
  const all = [StyleSheet.absoluteFill, { zIndex: 1 }]
  const [x, y] = [width / 2, height / 2]
  const lines = (
    <>
      <Path d={ONE_LINE} />
      <Path d={OTHER_LINE} />
    </>
  )
  const own = {
    fill: 'none',
    stroke: ink,
    strokeWidth: THICK,
    strokeLinejoin: 'round',
    strokeLinecap: 'round',
  } as const
  if (to !== 'through') {
    const goes = (from: number, until: number) =>
      at.interpolate({ inputRange: [0, 1], outputRange: [from, until] })
    const [side, r] = [300 * ONE, to]
    return (
      <Animated.View pointerEvents="none" style={[all, { backgroundColor: field }]}>
        <Animated.View
          style={{
            ...{ position: 'absolute', left: x - side / 2, top: y - side / 2, width: side, height: side },
            transform: [
              { translateX: goes(0, r ? r.left + r.width / 2 - x : 0) },
              { translateY: goes(0, r ? r.top + r.height / 2 - y : 0) },
              { scale: goes(1, r ? r.width / side : 1) },
            ],
          }}
        >
          <Svg width={side} height={side} viewBox="0 0 300 300" {...own}>
            {lines}
          </Svg>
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
      <Svg
        style={StyleSheet.absoluteFill}
        width={width}
        height={height}
        viewBox={`${left} ${top} ${w} ${h}`}
        {...own}
      >
        {lines}
      </Svg>
    </Animated.View>
  )
}
