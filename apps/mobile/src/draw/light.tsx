/** The lamp. It opens from behind what they have and has a soft edge, the way a lamp fills a room. */
import { use, useEffect, useState } from 'react'
import { Animated, Easing, StyleSheet, View, type ViewStyle } from 'react-native'
import { isStill } from './moves.tsx'
import type { Node } from './style.ts'
import { Top } from './top.tsx'
import { color, length, type Screen } from './values.ts'

const EASE = Easing.bezier(0.4, 0.12, 0.3, 1)
/** Drawn small and made bigger, which costs a phone nothing. */
const SMALL = 200
/** So much of it is light. The rest is its edge. */
const FULL = 0.62

export function Light({ node, screen }: { node: Node; screen: Screen }) {
  const { box, vars, letters } = node.drawn
  const on = box.opacity === 1
  // They've seen it come on, so coming back to it isn't news.
  const already = node.up?.up?.props['data-already'] !== undefined
  const [at] = useState(() => new Animated.Value(on && (already || isStill()) ? 1 : 0))
  const [size, setSize] = useState({ w: screen.w, h: screen.h / 2 })
  useEffect(() => {
    if (isStill()) return at.setValue(on ? 1 : 0)
    const run = Animated.timing(at, {
      ...{ toValue: on ? 1 : 0, duration: on ? 1500 : 400, easing: on ? EASE : Easing.ease },
      useNativeDriver: true,
    })
    run.start()
    return () => run.stop()
  }, [at, on])
  const a = { screen, vars, em: letters.size, line: letters.size, color: letters.color }
  const from = length(vars['--at'] ?? '48%', a) ?? { px: 0, part: 48 }
  const y = from.px + (from.part * size.h) / 100
  const far = Math.hypot(size.w / 2, Math.max(y, size.h - y)) / FULL
  const is = (name: string) => color(vars[name] ?? '', a) ?? 'transparent'
  const [core, lamp] = [is('--color-lamp-core'), is('--color-lamp')]
  const none = lamp.replace(/[\d.]+\)$/, '0)')
  const { opacity: _, ...rest } = box
  const off = is('--color-off')
  const above = on ? lamp : off
  // The light has to have reached the edges first.
  const filled = at.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0, 0, 1] })
  const tops = use(Top)
  useEffect(() => tops?.field(above), [tops, above])
  return (
    <>
      {/* What's above it when the page is pulled down. */}
      <View style={[ABOVE, { backgroundColor: off }]} />
      <Animated.View style={[ABOVE, { backgroundColor: lamp, opacity: filled }]} />
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}
        onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      >
        <Animated.View
          style={{
            ...{ position: 'absolute', width: SMALL, height: SMALL, top: y - SMALL / 2 },
            left: (size.w - SMALL) / 2,
            experimental_backgroundImage: `radial-gradient(circle closest-side at 50% 50%, ${core}, ${lamp} 40%, ${lamp} ${FULL * 100}%, ${none} 100%)`,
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
