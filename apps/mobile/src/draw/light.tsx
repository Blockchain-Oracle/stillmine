/** The wallet's own colour. It opens from behind what they have, or out of the switch that was pressed, with a soft edge. */
import { use, useEffect, useState } from 'react'
import { Animated, Easing, StyleSheet, View, type ViewStyle } from 'react-native'
import { isOpening } from '../opening.tsx'
import { seeThrough } from './ink.ts'
import { isStill } from './moves.tsx'
import type { Node } from './style.ts'
import { Top } from './top.tsx'
import { color, length, named, type Screen } from './values.ts'

const OPENS = { duration: 1500, easing: Easing.bezier(0.4, 0.12, 0.3, 1) }
const CLOSES = { duration: 620, easing: Easing.bezier(0.2, 0.5, 0.6, 1) }
/** Drawn small and made bigger, which costs a phone nothing. */
const SMALL = 200
/** So much of it is the full colour. The rest is its edge. */
const FULL = 0.62

export function Light({ node, screen }: { node: Node; screen: Screen }) {
  const { box, vars, letters } = node.drawn
  const on = box.opacity === 1
  // They've seen it come on, so coming back to it isn't news.
  const already = [node.up?.up?.props['data-already'], node.props['data-first']].some(
    (is) => is !== undefined,
  )
  const [at] = useState(() => new Animated.Value(on && (already || isStill()) ? 1 : 0))
  const [size, setSize] = useState({ w: screen.w, h: screen.h / 2 })
  useEffect(() => {
    // Behind the mark they come through, their colour is there already.
    if (isStill() || (on && isOpening())) return at.setValue(on ? 1 : 0)
    const run = Animated.timing(at, {
      ...{ toValue: on ? 1 : 0, ...(on ? OPENS : CLOSES) },
      useNativeDriver: true,
    })
    run.start()
    return () => run.stop()
  }, [at, on])
  const a = { screen, vars, em: letters.size, line: letters.size, color: letters.color }
  const place = (name: string, middle: string, all: number) => {
    const { px, part } = length(named(`var(${name})`, vars) ?? middle, a) ?? { px: 0, part: 50 }
    return px + (part * all) / 100
  }
  const [x, y] = [place('--across', '50%', size.w), place('--at', '48%', size.h)]
  const far = Math.hypot(Math.max(x, size.w - x), Math.max(y, size.h - y)) / FULL
  const is = (name: string) => color(named(`var(${name})`, vars) ?? '', a) ?? 'transparent'
  const field = is('--field')
  const { opacity: _, ...rest } = box
  const off = is('--color-off')
  const above = on ? field : off
  // The colour has to have reached the edges first.
  const filled = at.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0, 0, 1] })
  const tops = use(Top)
  useEffect(() => tops?.field(above), [tops, above])
  return (
    <>
      {/* What's above it when the page is pulled down. */}
      <View style={[ABOVE, { backgroundColor: off }]} />
      <Animated.View style={[ABOVE, { backgroundColor: field, opacity: filled }]} />
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}
        onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      >
        <Animated.View
          style={{
            ...{ position: 'absolute', width: SMALL, height: SMALL, top: y - SMALL / 2 },
            left: x - SMALL / 2,
            experimental_backgroundImage: `radial-gradient(circle closest-side at 50% 50%, ${field}, ${field} ${FULL * 100}%, ${seeThrough(field)} 100%)`,
            opacity: at.interpolate({ inputRange: [0, 0.08, 1], outputRange: [0, 1, 1] }),
            transform: [
              { scale: at.interpolate({ inputRange: [0, 1], outputRange: [0.05, (2 * far) / SMALL] }) },
            ],
          }}
        />
        <Animated.View style={[rest as ViewStyle, { opacity: filled }]} />
      </View>
    </>
  )
}
const ABOVE: ViewStyle = { position: 'absolute', top: -800, height: 801, start: 0, end: 0 }
