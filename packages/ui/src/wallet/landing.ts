/** Money landing: the coin falls past the balance, which counts as it passes, and settles into its row. */
import { type Arrival, arrivals } from '@stillmine/core/read/arrivals'
import type { Home } from '@stillmine/core/read/home'
import { type RefObject, useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { NEWS } from './bindings.tsx'
import { useInside } from './frame.tsx'

/** How long the coin falls, in milliseconds. */
const FALL = 560
/** Payments final in the same block reach us a moment apart. */
const GATHER = 150
/** Stellar's public record can run this far behind. */
const LATE = 120_000

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
/** Money that comes while you're in another tab waits, and lands when you're back to see it. */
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

/** The wallet before this money, with everything else already true. */
const without = (h: Home, a: Arrival): Home => ({
  ...h,
  coins: h.coins.map((c) => (c.id === a.coin ? { ...c, amount: '0' } : c)),
  history: h.history && { rows: h.history.rows.filter((r) => !a.hashes.includes(r.hash)) },
})
/** A wallet made a moment ago: its first money hasn't been seen landing yet. */
export const beforeFirst = (h: Home): Home => ({
  ...h,
  coins: h.coins.map((c) => ({ ...c, amount: '0' })),
  history: h.history && { rows: h.history.rows.filter((r) => r.kind !== 'opened') },
})

const openedIn = (h?: Home) => !!h?.history?.rows.some((r) => r.kind === 'opened')

/**
 * What Home draws. `seen` is what this person last saw, kept above the screens: money that came while they were on
 * another one, or away, still lands in front of them. The balance picks the money up a moment before its row does,
 * so the two are kept apart.
 */
export function useLanding(
  fresh: Home | undefined,
  seen: RefObject<Home | undefined>,
  /** Money from these was theirs all along. It's in the balance, but it isn't news. */
  own: ReadonlySet<string>,
) {
  const box = useInside()
  const [top, setTop] = useState(seen.current ?? fresh)
  const [rows, setRows] = useState(seen.current ?? fresh)
  const [news, setNews] = useState<Arrival>()
  const [late, setLate] = useState(false)
  const newest = useRef(fresh)
  const theirs = useRef(own)
  theirs.current = own
  const last = useRef<Arrival>(undefined)
  const busy = useRef<Promise<void>>(Promise.resolve())
  const gone = useRef(false)

  const land = useCallback(
    async (a: Arrival, next: Home) => {
      const show = (h: Home) => {
        setTop(h)
        setRows(h)
      }
      // The notice the first money held back opens now, before the next coin is aimed.
      if (last.current?.first && !a.first) {
        flushSync(() => setNews(undefined))
        await wait(450)
      }
      last.current = a
      if (a.first) setLate(true)
      const find = () => box?.querySelector<HTMLElement>(`[data-coin="${a.coin}"] .wl-logo`)
      // A coin you've never held gets its row first, so there's somewhere to land.
      if (!find() && !still()) flushSync(() => show(without(next, a)))
      const logo = find()
      const total = box?.querySelector<HTMLElement>('.wl-total')
      if (!box || !logo || !total || still() || gone.current) {
        show(next)
        setNews(a)
        return
      }
      const frame = box.getBoundingClientRect()
      const to = logo.getBoundingClientRect()
      const mid = total.getBoundingClientRect()
      const coin = logo.cloneNode(true) as HTMLElement
      coin.classList.add('wl-fall')
      coin.style.left = `${to.left - frame.left}px`
      coin.style.top = `${to.top - frame.top}px`
      box.append(coin)
      // Beside a page there's no heading of its own, so it falls from the top of its side.
      const side = box.querySelector('.wl-have')?.getBoundingClientRect().top
      const head = side ?? box.querySelector('.wl-head')?.getBoundingClientRect().bottom ?? frame.top
      const start = Math.max(head - frame.top + 4, 8)
      const drop = Math.max(to.top - frame.top - start, 0)
      const fall = coin.animate(falling(-drop, 0), { duration: FALL, fill: 'both' })
      coin.animate(
        [
          { opacity: 0, scale: 0.4 },
          { opacity: 1, scale: 1 },
        ],
        { duration: 180, easing: 'cubic-bezier(.3, 1.5, .5, 1)' },
      )
      const past = mid.top + mid.height / 2 - frame.top - start - to.height / 2
      await wait(Math.sqrt(Math.min(Math.max(past / (drop || 1), 0), 1)) * FALL)
      setTop(next)
      setNews(a)
      await Promise.race([fall.finished, wait(FALL)])
      coin.remove()
      if (gone.current) return
      setRows(next)
      tap()
      settle(box, a.coin)
      await wait(700)
    },
    [box],
  )

  useEffect(() => {
    gone.current = false
    return () => {
      gone.current = true
      for (const c of box?.querySelectorAll('.wl-fall') ?? []) c.remove()
    }
  }, [box])

  useEffect(() => {
    newest.current = fresh
    if (!fresh || !box) return
    const go = async () => {
      await watched()
      const next = newest.current
      if (!next || next === seen.current || gone.current) return
      // What landed long before the last look isn't falling now. It's only drawn.
      const came = arrivals(seen.current, next, (seen.current?.read ?? 0) - LATE, theirs.current)
      seen.current = next
      for (const a of came) await land(a, next)
      if (came.length) return
      setTop(next)
      setRows(next)
    }
    const id = setTimeout(
      () => {
        busy.current = busy.current.then(go, go)
      },
      seen.current ? GATHER : 0,
    )
    return () => clearTimeout(id)
  }, [fresh, seen, box, land])

  useEffect(() => {
    if (!news) return
    const id = setTimeout(() => setNews(undefined), NEWS)
    return () => clearTimeout(id)
  }, [news])

  /** The money that opened this wallet hasn't landed yet, or is still the news. Nothing else is said until then. */
  const first = !!news?.first || (openedIn(fresh) && !openedIn(rows))
  return { top, rows, news, first, late }
}

/** The row takes the weight, and the ones under it feel it a little less each. */
function settle(box: HTMLElement, id: string) {
  const list = [...box.querySelectorAll<HTMLElement>('[data-coin]')]
  const at = list.findIndex((el) => el.dataset.coin === id)
  list[at]
    ?.querySelector('.wl-logo')
    ?.animate(
      [
        { transform: 'scale(1.14, .84) translateY(4px)', easing: 'ease-out' },
        { transform: 'scale(.95, 1.07) translateY(-3px)', offset: 0.35, easing: 'ease-in-out' },
        { transform: 'scale(1.02, .98)', offset: 0.68, easing: 'ease-in-out' },
        { transform: 'none' },
      ],
      { duration: 460 },
    )
  list.slice(at).forEach((el, i) => {
    el.animate(
      [
        { transform: 'none', easing: 'ease-out' },
        { transform: `translateY(${5 / (i + 1)}px)`, offset: 0.25, easing: 'cubic-bezier(.3, .7, .3, 1)' },
        { transform: 'none' },
      ],
      { duration: 420, delay: i * 35 },
    )
  })
}

/** The same fall, the other way: the coin leaves through the top once Stellar says it's gone. */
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
