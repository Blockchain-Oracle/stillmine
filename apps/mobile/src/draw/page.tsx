/** What every element on screen needs to know: how much room there is, what it stands in, and what's being typed in. */
import {
  createContext,
  type ReactNode,
  use,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useState,
  useSyncExternalStore,
} from 'react'
import { Keyboard, LayoutAnimation, Platform, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { draw, type Node, typeIn } from './style.ts'
import type { Screen } from './values.ts'

/** Changes when something inside an element comes or goes, or another field is typed in. Only who asked listens. */
let seen = 0
const listening = new Set<() => void>()
let due = false
/** Told once for everything that came or went together, and still before it's painted. */
export const changed = () => {
  seen++
  if (due) return
  due = true
  settle?.()
  queueMicrotask(() => {
    due = false
    for (const f of [...listening]) f()
  })
}
/**
 * What has just come begins to listen only after it's painted, and then a page opens without what depends on its header
 * and jumps. An update that's asked for while it comes makes React go through all of that first.
 */
let settle: (() => void) | undefined
function Settles() {
  const [, again] = useReducer((n: number) => n + 1, 0)
  useLayoutEffect(() => {
    settle = again
    return () => {
      settle = undefined
    }
  }, [])
  return null
}
const listen = (f: () => void) => {
  listening.add(f)
  return () => listening.delete(f)
}
export const useSeen = (asks: () => boolean) => useSyncExternalStore(listen, () => (asks() ? seen : 0))
export const typing = (n: Node | undefined) => {
  typeIn(n)
  changed()
}

interface Here {
  node: Node
  /** Among words already, so what comes is more of them. */
  inWords: boolean
  /** Somebody who can't see the screen has heard it already. */
  quiet?: boolean
}
export const Here = createContext<Here | undefined>(undefined)
export const useHere = () => {
  const h = use(Here)
  if (!h) throw new Error('Nothing is drawn outside the page')
  return h
}
export const Room = createContext<Screen>({ w: 390, h: 844, top: 0, bottom: 0 })

/**
 * How much of the screen the phone's keyboard has. Android counts it from its own bar up, so that one is added: with
 * keys of its own plugged in, a phone says there's a keyboard as tall as nothing at all.
 */
function useKeyboard(bar: number) {
  const [has, set] = useState<number>()
  useEffect(() => {
    const ios = Platform.OS === 'ios'
    const to = (h: number | undefined, ms = 250) => {
      LayoutAnimation.configureNext({ duration: ms || 1, update: { type: ios ? 'keyboard' : 'easeOut' } })
      set(h)
    }
    const all = [
      Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) =>
        to(e.endCoordinates.height, e.duration),
      ),
      Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', (e) => to(undefined, e.duration)),
    ]
    return () => {
      for (const s of all) s.remove()
    }
  }, [])
  if (has === undefined) return 0
  const all = Platform.OS === 'android' ? has + bar : has
  return all > bar ? all : 0
}

interface Size {
  width: number
  height: number
  top: number
  bottom: number
}
/** Drawn as on another phone, in a corner of this one. Only the walk through every state asks for that. */
let as: Size | undefined
export const drawAs = (size: Size | undefined) => {
  as = size
}
function useSize() {
  const { width, height } = useWindowDimensions()
  const { top, bottom } = useSafeAreaInsets()
  const keyboard = useKeyboard(bottom)
  if (!as) return { ...{ width, height, top, bottom, as }, keys: keyboard }
  return { ...as, as, keys: Math.max(0, as.height - (height - keyboard)) }
}

/** For whoever asks about the look without standing on the page. */
let screenNow: Screen = { w: 390, h: 844, top: 0, bottom: 0 }
export const theScreen = () => screenNow

/** Somebody's here, so the wallet doesn't close by itself. */
const used = () => void window.dispatchEvent(new Event('pointerdown'))
const NONE: ReadonlySet<string> = new Set()
/** The page itself. Everything the wallet draws stands in this. */
export function Page({ dark, right, children }: { dark: boolean; right: boolean; children: ReactNode }) {
  const { width, height, top, bottom, as, keys } = useSize()
  const screen = useMemo(
    () => ({ w: width, h: height - keys, top, bottom: keys ? 0 : bottom }),
    [width, height, keys, top, bottom],
  )
  screenNow = screen
  const node = useMemo(() => {
    const make = (tag: string, props: Node['props'], up?: Node): Node => {
      const n = { ...{ tag, props, up, cls: [], kids: [], is: NONE }, found: new Set<number>() }
      return { ...n, drawn: draw(n, screen) }
    }
    const html = make('html', { 'data-theme': dark ? 'dark' : 'light', dir: right ? 'rtl' : 'ltr' })
    return make('body', {}, html)
  }, [dark, right, screen])
  const here = useMemo(() => ({ node, inWords: false }), [node])
  return (
    <Room value={screen}>
      <Here value={here}>
        <View
          onTouchStart={used}
          style={{
            ...(as ? { position: 'absolute', width, height: as.height, overflow: 'hidden' } : { flex: 1 }),
            direction: right ? 'rtl' : 'ltr',
            backgroundColor: node.drawn.box.backgroundColor as string,
          }}
        >
          <Settles />
          {children}
        </View>
      </Here>
    </Room>
  )
}
