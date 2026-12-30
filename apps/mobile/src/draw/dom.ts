/**
 * What a screen's own code can ask of something it has drawn, as in a browser: how large it is, what stands around it,
 * and to change a length or a mark on it. Every element has one, whether anyone asks or not.
 */
import { useReducer, useRef, useState } from 'react'
import type { HostInstance } from 'react-native'
import type { Handle } from './hand.ts'
import { sheet } from './sheet.ts'
import type { Node, Props } from './style.ts'

/** What's changed on an element after it was written. */
export interface Changes {
  style: Readonly<Record<string, string>>
  /** `data-…` and the like. Nothing: it's taken away. */
  marks: Readonly<Record<string, string | undefined>>
}
export const AS_WRITTEN: Changes = { style: {}, marks: {} }
export const changed = (written: Props, changes: Changes): Props =>
  changes === AS_WRITTEN
    ? written
    : { ...written, ...changes.marks, style: { ...(written.style as object), ...changes.style } }
/** `name` and `to`: the one thing that's different. Without them something was taken away. */
type Put = (change: (was: Changes) => Changes, name?: string, to?: string) => void
/**
 * What its own code has changed on it. Being drawn again takes too long for something that moves on every frame, so
 * `straight` may put that on the screen by itself. It's remembered here either way, and the next time it's drawn it
 * starts from there. `drawn`: what it had when it was last drawn.
 */
export function useChanges(straight: (name: string, to: string, drawn: Changes) => boolean): [Changes, Put] {
  const [, again] = useReducer((n: number) => n + 1, 0)
  const now = useRef(AS_WRITTEN)
  const drawn = useRef(AS_WRITTEN)
  drawn.current = now.current
  const goes = useRef(straight)
  goes.current = straight
  const [put] = useState(() => {
    const is: Put = (change, name, to) => {
      const was = now.current
      now.current = change(was)
      if (now.current === was) return
      if (name !== undefined && to !== undefined && goes.current(name, to, drawn.current)) return
      again()
    }
    return is
  })
  return [now.current, put]
}
interface Is {
  node: () => Node
  view: () => HostInstance | null
  put: Put
  does?: Partial<Handle> | undefined
  /** How far it's been read, for what scrolls. */
  read?: () => number
}
export interface Dom extends Omit<Handle, 'closest'> {
  readonly isDom: true
  readonly offsetWidth: number
  readonly offsetHeight: number
  readonly offsetTop: number
  readonly offsetLeft: number
  readonly clientHeight: number
  readonly clientWidth: number
  readonly scrollHeight: number
  readonly scrollTop: number
  readonly style: { setProperty(name: string, to: string): void; removeProperty(name: string): void }
  readonly dataset: Record<string, string | undefined>
  readonly children: readonly never[]
  setAttribute(name: string, to: string): void
  removeAttribute(name: string): void
  toggleAttribute(name: string, is: boolean): void
  getBoundingClientRect(): Box
  matches(what: string): boolean
  closest(what: string): Dom | null
  querySelector(what: string): Dom | null
  querySelectorAll(what: string): Dom[]
  contains(other: unknown): boolean
  /** Nothing else here takes a finger from what it's on. */
  setPointerCapture(): void
  releasePointerCapture(): void
  /** What moves here is named in `phone.css`. */
  animate(): { onfinish?: () => void }
  /** Only for being scrolled. Everything else is said by the page itself. */
  addEventListener(what: string, tell: () => void): void
  removeEventListener(what: string, tell: () => void): void
  /** Told whenever its size changes. */
  sizes: Set<() => void>
}
interface Box {
  x: number
  y: number
  left: number
  top: number
  right: number
  bottom: number
  width: number
  height: number
}
export const NOWHERE: Box = { ...{ x: 0, y: 0, left: 0, top: 0, right: 0, bottom: 0 }, width: 0, height: 0 }

/** Everything that's on screen, by what stays the same about it for as long as it's there. */
const all = new Map<Set<number>, Dom>()
export const domOf = (n: Node | undefined): Dom | undefined => n && all.get(n.found)
/** From the top of the screen down. They're kept in the order they came, and the first answer may have come last. */
export const find = (what: string, inside?: Node) => {
  const some = [...all.values()].filter((d) => d.matches(what) && (!inside || within(d, inside)))
  if (some.length < 2) return some
  return some
    .map((d) => [d, d.getBoundingClientRect()] as const)
    .sort(([, a], [, b]) => a.top - b.top || a.left - b.left)
    .map(([d]) => d)
}
const nodes = new WeakMap<Dom, () => Node>()
const within = (d: Dom, inside: Node) => {
  for (let u = nodes.get(d)?.().up; u; u = u.up) if (u.found === inside.found) return true
  return false
}

/** `button`, `.sc`, `[inert]`, `input:not(.a)` or a few of them with commas. Nothing that says what it stands in. */
function fits(n: Node, what: string): boolean {
  return what.split(',').some((one) => {
    const s = one.trim()
    const tag = /^[a-z][a-z0-9]*/.exec(s)?.[0]
    if (tag && tag !== n.tag) return false
    for (const [, cls] of s.matchAll(/\.([\w-]+)/g)) if (!n.cls.includes(cls ?? '')) return false
    for (const [, name = '', , is] of s.matchAll(/\[([\w-]+)(="?([^\]"]*)"?)?\]/g)) {
      const has = n.props[name]
      if (has === undefined || has === false || has === null || (is !== undefined && `${has}` !== is))
        return false
    }
    return !!s
  })
}

/** It's at its end at once, and whoever waits for that hears it a moment later. */
const over = () => ({
  set onfinish(tell: () => void) {
    queueMicrotask(tell)
  },
})
/** A shape's `stroke-width` is `strokeWidth` to whoever draws it. */
const drawnAs = (name: string) =>
  /^(data|aria)-/.test(name) ? name : name.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())
const kebab = (s: string) => `data-${s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`
export function makeDom({ node, view, put, does, read }: Is): Dom {
  const box = () => (view()?.getBoundingClientRect() as unknown as Box | undefined) ?? NOWHERE
  const around = () => domOf(node().up)?.getBoundingClientRect() ?? NOWHERE
  const mark = (name: string, to: string | undefined) =>
    put(
      (was) =>
        was.marks[name] === to && name in was.marks ? was : { ...was, marks: { ...was.marks, [name]: to } },
      ...([name, to] as const),
    )
  const hears = new Map<() => void, () => void>()
  const self: Dom = {
    isDom: true,
    ...{ focus: () => undefined, blur: () => undefined, select: () => undefined, scrollTo: () => undefined },
    ...{ scrollIntoView: () => undefined, click: () => undefined },
    ...does,
    get offsetWidth() {
      return Math.round(box().width)
    },
    get offsetHeight() {
      return Math.round(box().height)
    },
    // On a page that scrolls it's as far down as it was written, wherever it has been read to.
    get offsetTop() {
      const on = view()
      const own = node().up?.drawn.scrolls === 'y' && on?.offsetTop
      return Math.round(typeof own === 'number' ? own : box().top - around().top)
    },
    get offsetLeft() {
      const on = view()
      const own = node().up?.drawn.scrolls === 'x' && on?.offsetLeft
      return Math.round(typeof own === 'number' ? own : box().left - around().left)
    },
    get clientWidth() {
      return Math.round(box().width)
    },
    get clientHeight() {
      return Math.round(box().height)
    },
    get scrollHeight() {
      return Math.round(box().height)
    },
    get scrollTop() {
      return read?.() ?? 0
    },
    style: {
      setProperty: (name, to) =>
        put(
          (was) => (was.style[name] === to ? was : { ...was, style: { ...was.style, [name]: to } }),
          ...([name, to] as const),
        ),
      removeProperty: (name) =>
        put((was) => {
          if (!(name in was.style)) return was
          const { [name]: _, ...style } = was.style
          return { ...was, style }
        }),
    },
    dataset: new Proxy({} as Record<string, string | undefined>, {
      get: (_, k) => (typeof k === 'string' ? (node().props[kebab(k)] as string | undefined) : undefined),
      has: (_, k) => typeof k === 'string' && node().props[kebab(k)] !== undefined,
      set(_, k: string, to: string) {
        mark(kebab(k), to)
        return true
      },
      deleteProperty(_, k: string) {
        mark(kebab(k), undefined)
        return true
      },
    }),
    children: [],
    setAttribute: (name, to) => mark(drawnAs(name), to),
    removeAttribute: (name) => mark(drawnAs(name), undefined),
    toggleAttribute: (name, is) => mark(name, is ? '' : undefined),
    getBoundingClientRect: box,
    matches: (what) => fits(node(), what),
    closest(what) {
      for (let n: Node | undefined = node(); n; n = n.up) if (fits(n, what)) return domOf(n) ?? null
      return null
    },
    querySelector: (what) => find(what, node())[0] ?? null,
    querySelectorAll: (what) => find(what, node()),
    contains: (other) => {
      const o = nodes.get(other as Dom)?.()
      for (let n = o; n; n = n.up) if (n.found === node().found) return true
      return false
    },
    ...{ setPointerCapture: () => undefined, releasePointerCapture: () => undefined, animate: () => over() },
    addEventListener(what, tell) {
      if (what !== 'scroll' || hears.has(tell)) return
      hears.set(tell, sheet.watch(tell))
    },
    removeEventListener(_, tell) {
      hears.get(tell)?.()
      hears.delete(tell)
    },
    sizes: new Set(),
  }
  nodes.set(self, node)
  return self
}
/** What it is to the look. Without one it's the wallet itself, which everything stands in. */
export const nodeOf = (d?: object): Node | undefined => {
  if (d) return nodes.get(d as Dom)?.()
  const [wallet] = find('.wl-stage')
  return wallet && nodes.get(wallet)?.()
}
/** What scrolls it. */
export const around = (d: Dom) => sheet.around(nodes.get(d)?.())
/** From when it's on screen until it leaves. */
export function isThere(n: Node, dom: Dom) {
  const { found } = n
  all.set(found, dom)
  return () => {
    if (all.get(found) === dom) all.delete(found)
  }
}
