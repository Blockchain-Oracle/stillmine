/** An amount whose digits roll into place when it changes, drawn by the phone. */
import { memo, useLayoutEffect, useRef, useState } from 'react'
import { Animated, Text, type TextStyle, View, type ViewStyle } from 'react-native'
import type { Sign } from '../../../../../packages/ui/src/wallet/digits.tsx'
import { through, useInk } from '../../draw/ink.ts'
import { isStill } from '../../draw/moves.tsx'

export type { Sign }

/** As in the look: `.hm-roll`. */
const ROLLS = {
  duration: 950,
  easing: through(
    [0, 0],
    [0.09, 0.21],
    [0.2, 0.62],
    [0.31, 0.9],
    [0.41, 1.01],
    [0.5, 1.03],
    [0.65, 1.01],
    [1, 1],
  ),
}
const APART = 26
/** How tall a line of it is, how tall the letters are by themselves, and the room for what hangs over. */
const [LINE, TALL, OVER] = [1.04, 1.35, 0.06]
const COLUMN = '0123456789'.split('')
interface Near {
  inputRange: number[]
  outputRange: number[]
  extrapolate: 'clamp'
}
const NEAR = COLUMN.map((_, n): Near => {
  return { inputRange: [n - 0.9, n - 0.3, n + 0.3, n + 0.9], outputRange: [0, 1, 1, 0], extrapolate: 'clamp' }
})

export function Digits({ signs, still }: { signs: Sign[]; still?: boolean }) {
  const { ink, as } = useInk()
  // A coin's page makes them as big as there's room for, and smaller in the tile beside.
  const { letters, box } = as('span', 'hm-digits')
  const { size, spacing } = letters
  const [on, quiet] = [letters.color, ink('--quiet')]
  return (
    <View
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      style={[box as ViewStyle, { flexDirection: 'row', direction: 'ltr', flexShrink: 0 }]}
    >
      {signs.map(({ is, quiet: soft }, i) => {
        // Counted from the right, so the ones stay the ones when it grows.
        const from = signs.length - i
        const own = { size, spacing, color: soft ? quiet : on }
        return /^\d$/.test(is) ? (
          <Digit key={from} is={Number(is)} late={Math.min(from, 8) * APART} still={!!still} {...own} />
        ) : (
          <One key={`${from}${is}`} {...own}>
            {is}
          </One>
        )
      })}
    </View>
  )
}
interface Letters {
  size: number
  spacing: number
  color: string
}
/** One sign on its line. A phone gives letters more height than that, so what's over is taken back around them. */
const One = memo(({ size, spacing, color, children }: Letters & { children: string }) => {
  const more = ((TALL - LINE) / 2) * size
  const style: TextStyle = {
    ...{ fontFamily: 'Host Grotesk', fontWeight: '600', fontSize: size, lineHeight: TALL * size, color },
    ...{ letterSpacing: spacing, marginTop: -more, marginBottom: -more, includeFontPadding: false },
    fontVariant: ['tabular-nums'],
  }
  return (
    <Text allowFontScaling={false} style={style}>
      {children}
    </Text>
  )
})
const Digit = memo(({ is, late, still, ...own }: Letters & { is: number; late: number; still: boolean }) => {
  const [at] = useState(() => new Animated.Value(is))
  const stood = useRef(is)
  useLayoutEffect(() => {
    if (stood.current === is) return
    stood.current = is
    if (still || isStill()) return at.setValue(is)
    const run = Animated.timing(at, { toValue: is, delay: late, ...ROLLS, useNativeDriver: true })
    run.start()
    return () => run.stop()
  }, [is, late, still, at])
  const { size } = own
  const line = LINE * size
  return (
    <View style={{ overflow: 'hidden', marginVertical: -OVER * size, paddingVertical: OVER * size }}>
      {/* Gives the column its width. */}
      <View style={{ height: line, opacity: 0 }}>
        <One {...own}>{`${is}`}</One>
      </View>
      <Animated.View
        style={{
          ...{ position: 'absolute', top: OVER * size, left: 0 },
          transform: [
            { translateY: at.interpolate({ inputRange: [-1, 10], outputRange: [line, -10 * line] }) },
          ],
        }}
      >
        {COLUMN.map((n, i) => (
          // Soft where digits come and go: each is only there on its way through.
          <Animated.View key={n} style={{ height: line, opacity: at.interpolate(NEAR[i] as Near) }}>
            <One {...own}>{n}</One>
          </Animated.View>
        ))}
      </Animated.View>
    </View>
  )
})
