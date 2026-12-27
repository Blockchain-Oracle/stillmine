/** Money that came: which of it is news to this person. */
import { type Arrival, arrivals, cameIn } from '@stillmine/core/read/arrivals'
import type { Home } from '@stillmine/core/read/home'
import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { NEWS } from './bindings.tsx'

/** Payments final in the same block reach us a moment apart. */
const GATHER = 150
/** Stellar's public record can run this far behind. */
const LATE = 120_000

/** Money that comes while you're in another tab waits, and is news when you're back to see it. */
export const watched = () =>
  new Promise<void>((done) => {
    if (!document.hidden) return done()
    const back = () => {
      if (document.hidden) return
      document.removeEventListener('visibilitychange', back)
      done()
    }
    document.addEventListener('visibilitychange', back)
  })
/** Felt in the hand, when money has landed or arrived. */
export const tap = () => navigator.userActivation?.hasBeenActive && navigator.vibrate?.(12)

/** A wallet made a moment ago: nobody has seen any of its money land yet. */
export const beforeFirst = (h: Home): Home => ({
  ...h,
  history: h.history && { rows: h.history.rows.filter((r) => !cameIn(r)) },
})

/**
 * What Home draws, and the money that's news. `seen` is what this person last saw, kept above the screens: what came
 * while they were on another one, or away, is still told once.
 */
export function useLanding(
  fresh: Home | undefined,
  seen: RefObject<Home | undefined>,
  /** Money from these was theirs all along. It's in the balance, but it isn't news. */
  own: ReadonlySet<string>,
) {
  const [now, setNow] = useState(fresh)
  const [news, setNews] = useState<Arrival[]>([])
  /** The last answer that was gone through for news. Until it's the newest one, nobody can say there is none. */
  const [read, setRead] = useState<Home>()
  const theirs = useRef(own)
  theirs.current = own

  const take = useCallback(
    (next: Home) => {
      const last = seen.current
      // What landed long before the last look isn't news now. It's only drawn.
      const came = arrivals(last, next, (last?.read ?? 0) - LATE, theirs.current)
      seen.current = next
      setNow(next)
      setRead(next)
      if (!came.length) return
      setNews((n) => [...n, ...came])
      tap()
    },
    [seen],
  )

  const drawn = useRef(false)
  // The first answer is drawn at once, before anyone sees Home without it.
  useLayoutEffect(() => {
    if (!fresh) return
    if (!drawn.current && !document.hidden) {
      drawn.current = true
      return take(fresh)
    }
    let here = true
    const id = setTimeout(() => {
      void watched().then(() => {
        if (!here) return
        drawn.current = true
        take(fresh)
      })
    }, GATHER)
    return () => {
      here = false
      clearTimeout(id)
    }
  }, [fresh, take])

  const told = news[0]
  useEffect(() => {
    if (!told) return
    const id = setTimeout(() => setNews((n) => n.slice(1)), NEWS)
    return () => clearTimeout(id)
  }, [told])

  return { now, news: told, first: !!told?.first, none: !told && read === fresh }
}
