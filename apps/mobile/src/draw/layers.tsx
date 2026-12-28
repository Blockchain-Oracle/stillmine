/**
 * What stands over every page: a drawer, a picture up close, a line that says money came. It's written on the page it
 * belongs to and looks the way that says, but it's drawn above all of them, as a browser does with a `dialog`.
 */
import {
  type Context,
  type ReactNode,
  use,
  useLayoutEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from 'react'
import { StyleSheet, View } from 'react-native'
import { Here, Room, useHere } from './page.tsx'

interface One {
  who: object
  /** What's higher is drawn later. */
  high: number
  /** While it's open there's nothing else: what it covers isn't read out either. */
  alone: boolean
  is: ReactNode
}
let all: readonly One[] = []
const watching = new Set<() => void>()
const set = (next: readonly One[]) => {
  all = next
  for (const f of [...watching]) f()
}
const watch = (f: () => void) => {
  watching.add(f)
  return () => void watching.delete(f)
}

/**
 * What the pages were given, for as far as it isn't given again above them. Said before anything is drawn: one more
 * around a page that's already open would draw all of it anew, and what had moved on it would be back where it began.
 */
const carried: Context<unknown>[] = []
export const carries = <T,>(c: Context<T>) => void carried.push(c as unknown as Context<unknown>)

interface Over {
  high?: number
  alone?: boolean
  children: ReactNode
}
export function Layer({ high = 0, alone = false, children }: Over) {
  const { node } = useHere()
  const here = useMemo(() => ({ node, inWords: false }), [node])
  const screen = use(Room)
  const who = useRef({}).current
  // Always the same ones, in the same order.
  const given = carried.map((C) => [C, use(C)] as const)
  useLayoutEffect(() => {
    const is = given.reduceRight<ReactNode>(
      // biome-ignore lint/correctness/useJsxKeyInIterable: one inside the other, never a list
      (inside, [C, value]) => <C value={value}>{inside}</C>,
      <Room value={screen}>
        <Here value={here}>{children}</Here>
      </Room>,
    )
    const one = { who, high, alone, is }
    set(
      all.some((o) => o.who === who)
        ? all.map((o) => (o.who === who ? one : o))
        : [...all, one].sort((a, b) => a.high - b.high),
    )
  })
  useLayoutEffect(() => () => set(all.filter((o) => o.who !== who)), [who])
  return null
}
/** Where they are drawn: over the wallet, inside everything it was given. */
export function Layers() {
  const now = useSyncExternalStore(watch, () => all)
  const last = now.findLast((o) => o.alone)
  return now.map(({ who, is }) => (
    <View
      key={keyOf(who)}
      pointerEvents="box-none"
      style={StyleSheet.absoluteFill}
      accessibilityViewIsModal={who === last?.who}
    >
      {is}
    </View>
  ))
}
const keys = new WeakMap<object, number>()
let last = 0
const keyOf = (who: object) => {
  const is = keys.get(who) ?? ++last
  keys.set(who, is)
  return is
}
