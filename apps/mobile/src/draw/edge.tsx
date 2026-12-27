/** On an iPhone, a finger drawn in from the edge goes back. It does as soon as it's clear, without waiting for the end. */
import { type ReactNode, useMemo } from 'react'
import { PanResponder, Platform, useWindowDimensions, View } from 'react-native'

/** How near the edge it has to begin, and how far it has to go. */
const NEAR = 28
const FAR = 36

export function Edge({
  right,
  back,
  children,
}: {
  right: boolean
  back: () => boolean
  children: ReactNode
}) {
  const { width } = useWindowDimensions()
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, { moveX, dx, dy }) => {
          // Where it began. The gesture has an `x0` too, but that's 0 until somebody has taken it.
          const began = moveX - dx
          const from = right ? width - began : began
          const far = right ? -dx : dx
          return from <= NEAR && far > 8 && far > Math.abs(dy) * 1.5
        },
        onPanResponderGrant: () => {
          gone = false
        },
        onPanResponderMove: (_, { dx }) => {
          if (gone || (right ? -dx : dx) < FAR) return
          gone = true
          back()
        },
        onPanResponderTerminationRequest: () => false,
      }),
    [right, width, back],
  )
  if (Platform.OS !== 'ios') return children
  return (
    <View style={{ flex: 1 }} {...pan.panHandlers}>
      {children}
    </View>
  )
}
/** One finger goes back once. */
let gone = false
