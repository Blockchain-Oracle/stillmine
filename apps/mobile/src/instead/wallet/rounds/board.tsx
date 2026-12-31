/**
 * The paper of a phone, for what's drawn by hand on a round's page. The website's own engines work out every line, and
 * here they get another pen and a finger: along the line it reads the price, down the page it scrolls.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  Animated,
  type GestureResponderEvent,
  type HostInstance,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native'
import type { Pen } from '../../../../../../packages/ui/src/wallet/market/drawing.ts'
import type { BoardOf, Drawing, Inks } from '../../../../../../packages/ui/src/wallet/rounds/board-of.ts'
import { useInk } from '../../../draw/ink.ts'
import { isStill } from '../../../draw/moves.tsx'
import { useHere } from '../../../draw/page.tsx'
import { type Paged, Paper, QuickPen } from '../../../draw/paper.tsx'
import { sheet } from '../../../draw/sheet.ts'
import type { Node } from '../../../draw/style.ts'

/** This far, and it's either going along the graph or down the page. */
const SURE = 7
/** Whoever has the screen read to them hears where they are for this long. */
const READ_MS = 8_000

export const Board = <T extends Drawing>(p: BoardOf<T>) => (
  <div className={p.className}>
    <Drawn {...p} />
  </div>
)

interface Part {
  x: Animated.Value
  shows: Animated.Value
}
const part = (): Part => ({
  x: new Animated.Value(0, { useNativeDriver: true }),
  shows: new Animated.Value(0, { useNativeDriver: true }),
})

function Drawn<T extends Drawing>({ make, at, label, says, parts = [] }: BoardOf<T>) {
  const { ink } = useInk()
  const { node } = useHere()
  const now = useRef<Inks>(undefined)
  now.current = {
    ...{ ink: ink('--color-ink'), soft: ink('--color-soft'), page: ink('--color-page') },
    ...{ weave: ink('--weave'), up: ink('--color-up'), down: ink('--color-down') },
    ...{ good: ink('--color-in'), bad: ink('--color-out'), fill: ink('--color-fill') },
    ...{ inWash: ink('--color-in-wash'), outWash: ink('--color-out-wash'), ghost: ink('--color-ghost') },
    dark: isDark(node),
  }
  const box = useRef<HostInstance>(null)
  const paper = useRef<Paged>(null)
  const [size, setSize] = useState<[number, number]>([0, 0])
  const [lies] = useState(() => new Map(parts.map((name) => [name, part()])))

  // biome-ignore lint/correctness/useExhaustiveDependencies: there's one drawing for as long as there's paper
  useLayoutEffect(() => {
    const pen = new QuickPen()
    let over = false
    const drawing = make({
      pen: pen as unknown as Pen,
      coarse: true,
      still: isStill(),
      inks: () => now.current as Inks,
      soon: (draw) =>
        requestAnimationFrame((ms) => {
          if (over) return
          draw(ms)
          paper.current?.show(pen)
        }),
      put: (what, { x, shows }) => {
        lies.get(what)?.x.setValue(x)
        lies.get(what)?.shows.setValue(shows)
      },
      tap: () => navigator.vibrate(3),
    })
    at.current = drawing
    measure()
    return () => {
      over = true
      drawing.stop()
      at.current = undefined
    }
  }, [])
  const of = Object.values(now.current).join(' ')
  // biome-ignore lint/correctness/useExhaustiveDependencies: another theme
  useEffect(() => at.current?.recolour(), [of])

  const measure = useCallback(() => {
    const { width, height } = box.current?.getBoundingClientRect() ?? { width: 0, height: 0 }
    if (!width || !height) return
    setSize((was) => (was[0] === width && was[1] === height ? was : [width, height]))
    at.current?.size(width, height)
  }, [at])

  const h = useRef<{ left: number; top: number; x: number; y: number; going?: 'along' | 'down' | undefined }>(
    {
      ...{ left: 0, top: 0, x: 0, y: 0 },
    },
  )
  const goes = (going: 'along' | 'down' | undefined) => {
    h.current.going = going
    // The page stays where it is while a finger is on the graph.
    sheet.now?.hold(going === 'along')
  }
  useEffect(() => () => void sheet.now?.hold(false), [])
  const lets = () => {
    goes(undefined)
    at.current?.gone()
  }
  const hand = {
    onStartShouldSetResponder: () => true,
    onResponderGrant({ nativeEvent: { pageX, pageY } }: GestureResponderEvent) {
      const { left = 0, top = 0 } = box.current?.getBoundingClientRect() ?? {}
      const [x, y] = [pageX - left, pageY - top]
      h.current = { left, top, x, y }
      at.current?.over(x, y, { pressed: true, mouse: false, moved: false })
    },
    onResponderMove({ nativeEvent: { pageX, pageY } }: GestureResponderEvent) {
      const o = h.current
      const [x, y] = [pageX - o.left, pageY - o.top]
      if (!o.going) {
        const [across, down] = [Math.abs(x - o.x), Math.abs(y - o.y)]
        if (Math.max(across, down) < SURE) return
        // Without a name it's only for the eye, and there's nothing along it to read.
        goes(across < down && label ? 'down' : 'along')
        if (o.going === 'down') return at.current?.gone()
      }
      if (o.going === 'along') at.current?.over(x, y, { pressed: true, mouse: false, moved: true })
    },
    onResponderTerminationRequest: () => h.current.going !== 'along',
    onResponderRelease() {
      const { going, x, y } = h.current
      if (!going) at.current?.press?.(x, y)
      lets()
    },
    onResponderTerminate: lets,
  }
  const read = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(read.current), [])
  const step = (way: -1 | 1) => {
    at.current?.step?.(way)
    clearTimeout(read.current)
    read.current = setTimeout(() => at.current?.gone(), READ_MS)
  }

  return (
    <>
      <View
        ref={box}
        onLayout={measure}
        style={StyleSheet.absoluteFill}
        {...hand}
        {...(label && {
          accessible: true,
          accessibilityRole: 'adjustable',
          accessibilityLabel: label,
          accessibilityValue: { text: says ?? '' },
          accessibilityActions: [{ name: 'increment' }, { name: 'decrement' }],
          onAccessibilityAction: (e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1),
        })}
      >
        <Paper at={paper} wide={size[0]} high={size[1]} />
      </View>
      {parts.map((name) => {
        const is = lies.get(name)
        return (
          <Animated.View
            key={name}
            pointerEvents="none"
            style={[LIES, { opacity: is?.shows, transform: [{ translateX: is?.x ?? 0 }] }]}
          >
            <i className={name} />
          </Animated.View>
        )
      })}
    </>
  )
}

const isDark = (n: Node): boolean => (n.up ? isDark(n.up) : n.props['data-theme'] === 'dark')
const LIES: ViewStyle = { position: 'absolute', top: 0, bottom: 0, left: 0, width: 0 }
