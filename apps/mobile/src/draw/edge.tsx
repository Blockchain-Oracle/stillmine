/**
 * On an iPhone, a finger drawn in from the edge goes back. An arrow comes out from under it on the way, and turns dark
 * once letting go will do it, so it can be seen and still be taken back.
 */
import * as Haptics from 'expo-haptics'
import { type ReactNode, useMemo, useRef, useState } from 'react'
import { Animated, PanResponder, Platform, useWindowDimensions, View } from 'react-native'
import Svg, { Path } from 'react-native-svg'

/** How near the edge it has to begin, and how far it has to go. */
const NEAR = 32
const FAR = 64
const SIZE = 48

export function Edge({
  right,
  dark,
  can,
  back,
  children,
}: {
  right: boolean
  dark: boolean
  /** Whether there's anywhere to go back to. */
  can: () => boolean
  back: () => boolean
  children: ReactNode
}) {
  const { width } = useWindowDimensions()
  /** How far the finger has come, and how high it is. */
  const [come] = useState(() => new Animated.Value(0))
  const [high, setHigh] = useState<number>()
  const [will, setWill] = useState(false)
  const now = useRef(false)
  const pan = useMemo(() => {
    const turns = (is: boolean) => {
      if (now.current === is) return
      now.current = is
      setWill(is)
      if (is) void Haptics.selectionAsync()
    }
    const leaves = (goes: boolean) => {
      // Gone when it's back, and not only unseen: its shadow stayed in the page.
      Animated.timing(come, { toValue: 0, duration: goes ? 120 : 200, useNativeDriver: false }).start(
        ({ finished }) => finished && setHigh(undefined),
      )
      turns(false)
    }
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, { moveX, dx, dy }) => {
        // Where it began. The gesture has an `x0` too, but that's 0 until somebody has taken it.
        const began = moveX - dx
        const from = right ? width - began : began
        const far = right ? -dx : dx
        return from <= NEAR && far > 8 && far > Math.abs(dy) * 1.5 && can()
      },
      onPanResponderGrant: (_, { moveY }) => setHigh(moveY),
      onPanResponderMove: (_, { dx }) => {
        const far = Math.max(0, right ? -dx : dx)
        come.setValue(far)
        turns(far >= FAR)
      },
      // A quick one is meant as well, however short.
      onPanResponderRelease: (_, { dx, vx }) => {
        const [far, fast] = right ? [-dx, -vx] : [dx, vx]
        const goes = far >= FAR || (far > 20 && fast > 0.4)
        leaves(goes)
        if (goes) back()
      },
      onPanResponderTerminate: () => leaves(false),
      onPanResponderTerminationRequest: () => false,
    })
  }, [right, width, can, back, come])
  if (Platform.OS !== 'ios') return children
  const way = right ? -1 : 1
  const [paper, ink] = dark ? ['#2a2a28', '#f6f5f0'] : ['#ffffff', '#111110']
  return (
    <View style={{ flex: 1 }} {...pan.panHandlers}>
      {children}
      {high !== undefined && (
        <Animated.View
          pointerEvents="none"
          style={{
            ...{ position: 'absolute', top: high - SIZE / 2, width: SIZE, height: SIZE },
            ...(right ? { right: -SIZE } : { left: -SIZE }),
            ...{ alignItems: 'center', justifyContent: 'center', borderRadius: SIZE / 2 },
            backgroundColor: will ? ink : paper,
            boxShadow: '0 6px 18px rgba(0,0,0,0.18)',
            // Its shadow would look in from the edge all the time.
            opacity: come.interpolate({ inputRange: [0, 12], outputRange: [0, 1], extrapolate: 'clamp' }),
            transform: [
              {
                translateX: come.interpolate({
                  inputRange: [0, FAR, FAR * 4],
                  outputRange: [0, way * (SIZE + 14), way * (SIZE + 26)],
                }),
              },
            ],
          }}
        >
          <Svg width={22} height={22} viewBox="0 0 24 24">
            <Path
              d={right ? 'M5 12h14m-7 7 7-7-7-7' : 'M19 12H5m7 7-7-7 7-7'}
              {...{ stroke: will ? paper : ink, strokeWidth: 2.2, fill: 'none' }}
              {...{ strokeLinecap: 'round', strokeLinejoin: 'round' }}
            />
          </Svg>
        </Animated.View>
      )}
    </View>
  )
}
