/**
 * The phone writes the time and its battery over the top edge of a page. So what's scrolled goes away under that edge:
 * first under the field's own colour, and then under the sheet, which comes up behind the clock as it is. The field is
 * lit, so its colour there ends softly: a straight edge would cut through the light.
 */
import { StatusBar } from 'expo-status-bar'
import { createContext, use, useCallback, useMemo, useState } from 'react'
import { Animated, StyleSheet, View } from 'react-native'
import { Room } from './page.tsx'

interface Tops {
  /** The field's colour at its top. */
  field(color: string): void
  /** Where the sheet begins, its colour, and how round it is there. */
  sheet(is: Begins): void
}
interface Begins {
  y: number
  color: string
  round: number
}
export const Top = createContext<Tops | undefined>(undefined)

export function useTop() {
  const { top } = use(Room)
  const [scrolled] = useState(() => new Animated.Value(0))
  const [field, setField] = useState<string>()
  const [begins, setBegins] = useState<Begins>()
  const [under, setUnder] = useState(false)
  const tops = useMemo<Tops>(
    () => ({
      field: setField,
      sheet: (is) => setBegins((was) => (JSON.stringify(was) === JSON.stringify(is) ? was : is)),
    }),
    [],
  )
  const covers = begins ? begins.y - top / 2 : Number.POSITIVE_INFINITY
  const passed = useCallback((y: number) => setUnder(y > covers), [covers])
  // Gone before the sheet is there. On the sheet it would look like a shadow.
  const last = (begins?.y ?? 0) - top - SOFT
  const soft = top > 0 && field && last > 40 && (
    <Animated.View
      pointerEvents="none"
      style={{
        ...{ position: 'absolute', top, start: 0, end: 0, height: SOFT },
        experimental_backgroundImage: `linear-gradient(${field}, ${field.replace(/[\d.]+\)$/, '0)')})`,
        opacity: scrolled.interpolate({
          inputRange: [0, 20, last - 20, last],
          outputRange: [0, 1, 1, 0],
          extrapolate: 'clamp',
        }),
      }}
    />
  )
  const strip = top > 0 && (
    <View pointerEvents="none" style={[EDGE, { height: top }]}>
      {field && (
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: field,
              opacity: scrolled.interpolate({
                inputRange: [0, 20],
                outputRange: [0, 1],
                extrapolate: 'clamp',
              }),
            },
          ]}
        />
      )}
      {begins && (
        <Animated.View
          style={{
            height: top + begins.round,
            borderTopStartRadius: begins.round,
            borderTopEndRadius: begins.round,
            backgroundColor: begins.color,
            transform: [
              {
                translateY: scrolled.interpolate({
                  inputRange: [begins.y - top, begins.y + begins.round],
                  outputRange: [top, -begins.round],
                  extrapolate: 'clamp',
                }),
              },
            ],
          }}
        />
      )}
    </View>
  )
  const edge = (
    <>
      {soft}
      {strip}
    </>
  )
  return { tops, edge, scrolled, passed, under, field }
}
const SOFT = 28
const EDGE = { position: 'absolute', top: 0, start: 0, end: 0, overflow: 'hidden' } as const

/** The clock has to be read on whatever is under it: the wallet's own colour, and then the page. */
export function Clock({ under, dark, field }: { under: boolean; dark: boolean; field: string | undefined }) {
  const light = under || !field ? dark : isDeep(field)
  return <StatusBar style={light ? 'light' : 'dark'} animated />
}
/** Whether what's written on it is white, as the eye weighs its colours. */
export const isDeep = (rgba: string) => {
  const [r = 0, g = 0, b = 0] = rgba.match(/[\d.]+/g)?.map(Number) ?? []
  return r * 0.299 + g * 0.587 + b * 0.114 < 140
}
