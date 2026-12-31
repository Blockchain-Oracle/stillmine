/**
 * The phone writes the time and its battery over the top edge of a page. So what's scrolled goes away under that edge:
 * first under the field's own colour, and then under the sheet, which comes up behind the clock as it is. The field is
 * lit, so its colour there ends softly: a straight edge would cut through the light.
 */
import { StatusBar } from 'expo-status-bar'
import { createContext, use, useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Animated, StyleSheet, View } from 'react-native'
import { Room } from './page.tsx'

interface Tops {
  /** The field's colour at its top. */
  field(color: string): void
  /** Where the sheet begins, its colour, and how round it is there. */
  sheet(is: Begins): void
  /** This much of the page is always covered by its first line, which goes up behind the clock itself. */
  head(tall: number): void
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
  const [head, setHead] = useState(0)
  const [under, setUnder] = useState(false)
  const tops = useMemo<Tops>(
    () => ({
      field: setField,
      sheet: (is) => setBegins((was) => (JSON.stringify(was) === JSON.stringify(is) ? was : is)),
      head: setHead,
    }),
    [],
  )
  // The first line turns to the page's colour a little before the field has gone, as `Top` in `frame.tsx` says.
  const covers = begins ? begins.y - (head ? head + 14 : top / 2) : Number.POSITIVE_INFINITY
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
  const edge = !head && (
    <>
      {soft}
      {strip}
    </>
  )
  return { tops, edge, scrolled, passed, under, field }
}
const SOFT = 28
const EDGE = { position: 'absolute', top: 0, start: 0, end: 0, overflow: 'hidden' } as const

/** Pages that opened over everything else, the last one on top. The clock stands on them until they're closed. */
let over: { light: boolean }[] = []
const hears = new Set<() => void>()
const change = (now: typeof over) => {
  over = now
  for (const hear of hears) hear()
}
const useOver = () =>
  useSyncExternalStore(
    (hear) => {
      hears.add(hear)
      return () => void hears.delete(hear)
    },
    () => over.at(-1)?.light,
  )

/** The clock has to be read on whatever is under it: the wallet's own colour, and then the page. */
export function Clock({ under, dark, field }: { under: boolean; dark: boolean; field: string | undefined }) {
  // Whichever was drawn last would win, and Home may well be drawn after the page that covers it.
  const light = useOver() ?? (under || !field ? dark : isDeep(field))
  return <StatusBar style={light ? 'light' : 'dark'} animated />
}
export function ClockOn({ page }: { page: string }) {
  const light = /,\s*0\)$/.test(page) ? undefined : isDeep(page)
  useEffect(() => {
    if (light === undefined) return
    const me = { light }
    change([...over, me])
    return () => change(over.filter((o) => o !== me))
  }, [light])
  return light === undefined ? null : <StatusBar style={light ? 'light' : 'dark'} animated />
}
/** Whether what's written on it is white, as the eye weighs its colours. */
export const isDeep = (rgba: string) => {
  const [r = 0, g = 0, b = 0] = rgba.match(/[\d.]+/g)?.map(Number) ?? []
  return r * 0.299 + g * 0.587 + b * 0.114 < 140
}
