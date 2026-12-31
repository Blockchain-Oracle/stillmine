/** What scrolls: how far it's been read, and how much more of it there is. A drawer's stands over the page's. */
import type { Node } from './style.ts'

export interface Sheet {
  readonly top: number
  readonly tall: number
  readonly long: number
  /** Where its lower edge is, down from the top of the screen. */
  readonly end: number
  /** What stays at the bottom has taken its room. Before that, more of the page seems to be in sight than is. */
  readonly settled: boolean
  scrollTo(top: number): void
  scrollBy(by: number): void
  /** It stays where it is while a finger goes across something on it. */
  hold(still: boolean): void
}
/** The page that's open, and then what opened over it. */
let open: readonly Sheet[] = []
/** Whatever scrolls, by the element it is. */
const by = new Map<Set<number>, Sheet>()
/** Lists that aren't drawn to their end yet. What seems to be the end of the page isn't. */
let unmade = 0
const watching = new Set<() => void>()
export const sheet = {
  get now() {
    return open.at(-1)
  },
  get page() {
    return open[0]
  },
  is(n: Node, s: Sheet) {
    const { found } = n
    by.set(found, s)
    return () => void by.delete(found)
  },
  /** What scrolls it. */
  around(n: Node | undefined): Sheet | undefined {
    for (let u = n; u; u = u.up) {
      const s = by.get(u.found)
      if (s) return s
    }
    return open.at(-1)
  },
  /** How much of it is still out of sight below. Without a page, or before it's settled, nobody has seen the end. */
  left: (of = open.at(-1)) =>
    of?.settled && !unmade ? of.long - of.top - of.tall : Number.POSITIVE_INFINITY,
  /** A list has more than it has drawn, until this is called off. */
  more() {
    unmade++
    return () => void unmade--
  },
  open(s: Sheet) {
    open = [...open, s]
    return () => {
      open = open.filter((o) => o !== s)
    }
  },
  moved() {
    for (const f of [...watching]) f()
  },
  watch(f: () => void) {
    watching.add(f)
    return () => void watching.delete(f)
  },
}
