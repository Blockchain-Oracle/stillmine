/** The switch between Testnet and Mainnet, drawn by the phone. What pressing it does is the same as on the website. */
import { NETWORKS, type NetworkId } from '@stillmine/core/config'
import { type CSSProperties, useEffect, useRef, useState } from 'react'
import { Animated, Easing, type HostInstance, Pressable, StyleSheet, Text, View } from 'react-native'
import { through, useInk } from '../../draw/ink.ts'
import { isStill } from '../../draw/moves.tsx'
import { isPresent } from '../../draw/present.ts'
import { sheet } from '../../draw/sheet.ts'
import type { Node } from '../../draw/style.ts'
import type { Pressed } from './middle.ts'

export * from '../../../../../packages/ui/src/wallet/network.tsx'

/** As in the look: `.nw`. */
const [WIDE, HIGH, EDGE] = [176, 36, 3]
const ROOM = WIDE - EDGE * 2
const HALF = ROOM / 2
/** The edge in front goes first, and the one behind lets go after it. */
const FIRST = { duration: 260, easing: Easing.bezier(0.3, 0.7, 0.2, 1) }
const AFTER = {
  duration: 500,
  delay: 110,
  easing: through([0, 0], [0.14, 0.18], [0.34, 0.72], [0.48, 1], [0.58, 1.05], [0.74, 1.02], [1, 1]),
}
/** Where the pill was on the page before this one, so it still slides when another wallet takes over the page. */
let stood: NetworkId | undefined

export function NetworkSwitch({ now, onPress }: { now: NetworkId; onPress: (pressed: HTMLElement) => void }) {
  const { ink, right } = useInk()
  const view = useRef<HostInstance>(null)
  // In a page that's read from the right, Testnet stands there.
  const last = (n: NetworkId) => (n === 'mainnet') !== right
  const [edges] = useState(() => {
    const at = last(stood ?? now)
    return { from: new Animated.Value(at ? HALF : 0), to: new Animated.Value(at ? ROOM : HALF) }
  })
  const goes = last(now)
  useEffect(() => {
    stood = now
    const { from, to } = edges
    const [a, b] = goes ? [HALF, ROOM] : [0, HALF]
    if (isStill()) {
      from.setValue(a)
      to.setValue(b)
      return
    }
    const run = Animated.parallel([
      Animated.timing(from, { toValue: a, ...(goes ? AFTER : FIRST), useNativeDriver: true }),
      Animated.timing(to, { toValue: b, ...(goes ? FIRST : AFTER), useNativeDriver: true }),
    ])
    run.start()
    return () => run.stop()
  }, [now, goes, edges])

  const pressed: Pressed = {
    middle(to) {
      const box = view.current?.getBoundingClientRect()
      if (!box) return undefined
      return {
        '--across': `${Math.round(box.left + box.width * (last(to) ? 0.75 : 0.25))}px`,
        '--at': `${Math.round(box.top + box.height / 2 + (sheet.now?.top ?? 0))}px`,
      } as CSSProperties
    },
  }
  const press = () => {
    navigator.vibrate(8)
    onPress(pressed as unknown as HTMLElement)
  }
  const latest = useRef(press)
  latest.current = press
  useEffect(() => {
    if (!__DEV__) return
    const node = { tag: 'button', props: { 'aria-label': NETWORKS.mainnet.name }, cls: [] as string[] }
    return isPresent({
      node: () => node as unknown as Node,
      view: () => view.current,
      press: () => latest.current(),
    })
  }, [])
  const sides: NetworkId[] = right ? ['mainnet', 'testnet'] : ['testnet', 'mainnet']
  const names = (color: string) => (
    <View style={styles.names}>
      {sides.map((n) => (
        <Text key={n} maxFontSizeMultiplier={1} style={[styles.name, { color }]}>
          {NETWORKS[n].name}
        </Text>
      ))}
    </View>
  )
  const { from, to } = edges
  const round = Animated.subtract(to, ROOM)
  return (
    <Pressable
      ref={view}
      role="switch"
      aria-checked={now === 'mainnet'}
      aria-label={NETWORKS.mainnet.name}
      hitSlop={6}
      onPress={press}
      style={[styles.track, { backgroundColor: ink('--raised') }]}
    >
      {names(ink('--quiet'))}
      {/* Two boxes that each cut one end off, so both ends can go by themselves. The names in them stand still, and a
          letter changes as the pill gets to it. */}
      <Animated.View
        pointerEvents="none"
        style={[styles.cut, styles.end, { transform: [{ translateX: round }] }]}
      >
        <Animated.View
          style={[
            styles.fill,
            styles.start,
            { backgroundColor: ink('--on'), transform: [{ translateX: Animated.subtract(from, round) }] },
          ]}
        >
          <Animated.View style={[styles.fill, { transform: [{ translateX: Animated.multiply(from, -1) }] }]}>
            {names(ink('--ground'))}
          </Animated.View>
        </Animated.View>
      </Animated.View>
    </Pressable>
  )
}
const styles = StyleSheet.create({
  // Its two names are put in order here, so nothing turns them around once more.
  track: {
    width: WIDE,
    height: HIGH,
    padding: EDGE,
    borderRadius: HIGH / 2,
    flexShrink: 0,
    direction: 'ltr',
  },
  names: { flexDirection: 'row', alignItems: 'center', width: ROOM, height: HIGH - EDGE * 2 },
  name: {
    ...{ width: HALF, textAlign: 'center', fontFamily: 'Host Grotesk', fontWeight: '600', fontSize: 14 },
    letterSpacing: -0.07,
  },
  cut: {
    position: 'absolute',
    top: EDGE,
    left: EDGE,
    width: ROOM,
    height: HIGH - EDGE * 2,
    overflow: 'hidden',
  },
  fill: { width: ROOM, height: HIGH - EDGE * 2, overflow: 'hidden' },
  start: { borderTopLeftRadius: 15, borderBottomLeftRadius: 15 },
  end: { borderTopRightRadius: 15, borderBottomRightRadius: 15 },
})
