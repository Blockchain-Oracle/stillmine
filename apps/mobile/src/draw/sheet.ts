/** The page that's open: how far it's been read, and how much more of it there is. Nothing opens over it, so there's one. */
export interface Sheet {
  readonly top: number
  readonly tall: number
  readonly long: number
  /** What stays at the bottom has taken its room. Before that, more of the page seems to be in sight than is. */
  readonly settled: boolean
  scrollTo(top: number): void
  scrollBy(by: number): void
  /** It stays where it is while a finger goes across something on it. */
  hold(still: boolean): void
}
let now: Sheet | undefined
/** Lists that aren't drawn to their end yet. What seems to be the end of the page isn't. */
let unmade = 0
const watching = new Set<() => void>()
export const sheet = {
  get now() {
    return now
  },
  /** How much of it is still out of sight below. Without a page, or before it's settled, nobody has seen the end. */
  left: () => (now?.settled && !unmade ? now.long - now.top - now.tall : Number.POSITIVE_INFINITY),
  /** A list has more than it has drawn, until this is called off. */
  more() {
    unmade++
    return () => void unmade--
  },
  open(s: Sheet) {
    now = s
    return () => {
      if (now === s) now = undefined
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
