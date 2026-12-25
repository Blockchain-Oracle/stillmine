/** Money that came: which of it is news to this person, and the coin that leaves once a payment is really gone. */
import { type Arrival, arrivals, cameIn } from '@stillmine/core/read/arrivals'
import type { Home } from '@stillmine/core/read/home'
import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { NEWS } from './bindings.tsx'

/** How long a coin takes to leave, in milliseconds. */
const FALL = 560
/** Payments final in the same block reach us a moment apart. */
const GATHER = 150
/** Stellar's public record can run this far behind. */
const LATE = 120_000

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
/** Money that comes while you're in another tab waits, and is news when you're back to see it. */
const watched = () =>
  new Promise<void>((done) => {
    if (!document.hidden) return done()
    const back = () => {
      if (document.hidden) return
      document.removeEventListener('visibilitychange', back)
      done()
    }
    document.addEventListener('visibilitychange', back)
  })
const tap = () => navigator.userActivation?.hasBeenActive && navigator.vibrate?.(12)

/** Things really fall: distance grows with the square of time. */
const falling = (from: number, to: number) =>
  Array.from({ length: 13 }, (_, i) => ({ translate: `0 ${from + (to - from) * (i / 12) ** 2}px` }))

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

/** The coin leaves through the top once Stellar says it's gone. */
export function leave(box: HTMLElement, logo: HTMLElement) {
  tap()
  if (still()) return
  const frame = box.getBoundingClientRect()
  const from = logo.getBoundingClientRect()
  const coin = logo.cloneNode(true) as HTMLElement
  coin.classList.add('wl-fall', 'wl-leaving-coin')
  coin.style.left = `${from.left - frame.left}px`
  coin.style.top = `${from.top - frame.top}px`
  box.append(coin)
  const done = () => coin.remove()
  coin
    .animate(falling(0, -(from.bottom - frame.top + 8)), { duration: FALL, fill: 'both' })
    .finished.then(done, done)
}
