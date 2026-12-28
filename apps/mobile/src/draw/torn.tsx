/** A receipt's paper, torn at its ends. A page cuts it out with a mask, and here its outline is drawn. */
import { useState } from 'react'
import { StyleSheet, View, type ViewStyle } from 'react-native'
import Svg, { Path } from 'react-native-svg'

export type Tears = 'both' | 'foot'
/** How wide and how high one tooth is. */
const [WIDE, HIGH] = [10, 5]

function outline(w: number, h: number, at: Tears) {
  const many = Math.max(1, Math.round(w / WIDE))
  const step = w / many
  const along = (from: number, back: boolean) =>
    Array.from({ length: many * 2 + 1 }, (_, i) => {
      const n = back ? many * 2 - i : i
      return `${(n * step) / 2} ${n % 2 ? (back ? h : 0) : from}`
    })
  const top = at === 'both' ? along(HIGH, false) : ['0 0', `${w} 0`]
  return `M${[...top, ...along(h - HIGH, true)].join('L')}Z`
}

export function Torn({
  at,
  paper,
  edge,
  shadow,
}: {
  at: Tears
  paper: string
  edge: string
  shadow: unknown
}) {
  const [size, setSize] = useState<{ w: number; h: number }>()
  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      onLayout={({ nativeEvent: { layout } }) =>
        setSize((was) =>
          was?.w === layout.width && was.h === layout.height ? was : { w: layout.width, h: layout.height },
        )
      }
    >
      <View style={[IN, { backgroundColor: paper, boxShadow: shadow } as ViewStyle]} />
      {size && (
        <Svg width={size.w} height={size.h}>
          <Path d={outline(size.w, size.h, at)} fill={paper} stroke={edge} strokeWidth={0.6} />
        </Svg>
      )}
    </View>
  )
}
/** What casts the shadow lies under it, and never looks out between two teeth. */
const IN: ViewStyle = { position: 'absolute', top: HIGH, bottom: HIGH, left: 1, right: 1 }
