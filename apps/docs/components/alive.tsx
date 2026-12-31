'use client'
import { useRouter } from 'next/navigation'
import { type MouseEvent, type ReactNode, useEffect, useLayoutEffect, useRef } from 'react'
import { CANDLES, graph, placeOf, SHOWN, THREADS, thread, threadAt } from './moves'

const isStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches
/** A market never waits: so long until the next candle. */
const MARKET = 2000
/** Everything else takes turns, from the top down and then again: so long each has. */
const BEAT = 1200
/** A press waits this long for the next page, and no longer. */
const WAITS = 600
/** So many candles are left when you go near. */
const NEAR = 11
/** Real things land a little too far and come back. */
const SPRING = 'cubic-bezier(0.3, 1.7, 0.5, 1)'
/** Out of nothing, too large for a moment, and then as large as it is. */
const pop = (part: Element | null | undefined, delay = 0) =>
  part?.animate([{ scale: 0 }, { scale: 1.7, offset: 0.45 }, { scale: 1 }], {
    ...{ duration: 640, delay, easing: 'ease-out', fill: 'backwards' },
  })
/** Comes towards you, and goes back. */
const near = (part: Element | null | undefined, by: number, ms = BEAT) =>
  part?.animate([{ scale: 1 }, { scale: by, offset: 0.4 }, { scale: 1 }], {
    duration: ms,
    easing: 'ease-in-out',
  })

/** Calls `at` with 0 to 1, slow at both ends, until it's there. */
function glide(ms: number, at: (way: number) => void, then?: () => void) {
  const from = performance.now()
  const frame = (now: number) => {
    const t = Math.min(1, Math.max(0, now - from) / ms)
    at(t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2)
    if (t < 1) requestAnimationFrame(frame)
    else then?.()
  }
  requestAnimationFrame(frame)
}

/** The next candle grows, and the graph makes room for it. Every fourth time you go nearer, or back out. */
function price(phone: Element) {
  const way = phone.querySelector<SVGGElement>('.candles > g')
  let last = SHOWN - 1
  let many = SHOWN
  let times = 0
  return () => {
    if (!way || last + 1 >= CANDLES.length) return
    const was = placeOf(last, many)
    last += 1
    if (times++ % 4 === 0) many = many === SHOWN ? NEAR : SHOWN
    const is = placeOf(last, many)
    const between = (i: 0 | 1 | 2 | 3, by: number) => was[i] + (is[i] - was[i]) * by
    glide(900, (by) => {
      way.style.transform = graph([between(0, by), between(1, by), between(2, by), between(3, by)])
    })
    way.children[last]?.querySelector('rect')?.animate(
      [0, 0.9, 0.3, 1.25, 0.7, 1].map((tall) => ({ transform: `scaleY(${tall})` })),
      {
        ...{ duration: MARKET - 500, delay: 300, easing: 'ease-in-out', fill: 'backwards' },
      },
    )
  }
}

/** Up, or down. */
function sides(phone: Element) {
  const arrows = phone.querySelectorAll('.turn > svg:first-child path')
  return () => {
    near(phone.querySelector('.clock'), 1.16)
    arrows.forEach((arrow, i) => {
      const moves = [0, i ? 6 : -6, 0].map((by) => ({ translate: `0 ${by}px` }))
      arrow.animate(moves, { duration: 480, delay: i * 360, easing: 'ease-in-out' })
    })
  }
}

/** Time moves on: whoever traded first leaves on the left, and somebody new springs up. The tall one gets copied. */
function trades(phone: Element) {
  const poles = [...phone.querySelectorAll<HTMLElement>('.trades > i')]
  let first = 0
  return () => {
    const [gone, ...stay] = poles.map((_, i) => poles[(first + i) % poles.length] as HTMLElement)
    first = (first + 1) % poles.length
    gone?.style.setProperty('--at', '-30%')
    for (const [i, pole] of stay.entries()) pole.style.setProperty('--at', `${11 + i * 19.25}%`)
    setTimeout(() => {
      if (!gone) return
      gone.style.transition = 'none'
      gone.style.setProperty('--at', '88%')
      gone.animate([{ height: 0 }, {}], { duration: 420, easing: SPRING })
      pop(gone.querySelector('.seal'))
      pop(gone.querySelector('.copied'), 420)
      void gone.offsetWidth
      gone.style.transition = ''
    }, 600)
  }
}

/** The two rings turn against each other, like a lock. */
function lock(phone: Element) {
  const rings = phone.querySelectorAll<SVGPathElement>('.big path')
  let turned = 0
  return () => {
    turned += 72
    near(phone.querySelector('.big .seal'), 1.22)
    rings.forEach((ring, i) => {
      ring.style.rotate = `${i ? -turned : turned}deg`
    })
  }
}

/** A coin rides the threads to somebody, and they feel it land. */
function pay(phone: Element) {
  const threads = phone.querySelectorAll('.pay > svg path')
  const coin = phone.querySelector<HTMLElement>('.coin')
  const friend = phone.querySelector('.pay > .seal:last-of-type')
  const got = phone.querySelector('.got')
  return () => {
    if (coin) coin.style.opacity = '1'
    const ride = (way: number) => {
      const turned = way * Math.PI * 2
      threads.forEach((line, i) => {
        line.setAttribute('d', thread(i, turned))
      })
      if (!coin) return
      coin.style.left = `${way * 100}%`
      coin.style.scale = `${1 + Math.sin(Math.PI * way) * 1.4}`
      coin.style.top = `${threadAt(way, (THREADS - 1) / 2, turned) / 0.6}%`
    }
    const lands = () => {
      if (coin) coin.style.opacity = '0'
      near(friend, 1.3, 460)
      got?.animate(
        [
          { opacity: 0, translate: '0 8px' },
          { opacity: 1, translate: '0 0', offset: 0.2 },
          { opacity: 1, translate: '0 0', offset: 0.75 },
          { opacity: 0, translate: '0 -4px' },
        ],
        { duration: 1500, easing: 'ease-out' },
      )
    }
    glide(900, ride, lands)
  }
}

/** The four small ones, one after the other. */
const small = (phone: Element) => () =>
  phone.querySelectorAll('nav i').forEach((icon, i) => {
    icon.animate(
      [1, 1.2, 1].map((scale) => ({ scale })),
      { duration: 420, delay: i * 130, easing: 'ease-in-out' },
    )
  })

/** Where to begin. */
function start(phone: Element) {
  const arrow = phone.querySelector('.dock .arrow')
  const ring = phone.querySelector<SVGGElement>('.dock g')
  let turned = 0
  return () => {
    turned += 120
    if (ring) ring.style.rotate = `${turned}deg`
    arrow?.animate(
      [0, 9, 0].map((by) => ({ translate: `${by}px 0` })),
      { duration: 620, easing: 'ease-in-out' },
    )
  }
}

/** The page grows out of what was pressed, the way an app opens on a phone, and the rest comes towards you. */
function growFrom(at: DOMRect) {
  const how = { duration: 480, easing: 'cubic-bezier(0.25, 0.9, 0.25, 1)', fill: 'both' } as const
  const [wide, tall] = [innerWidth, innerHeight]
  const size = at.width / wide
  const middle = `${at.x + at.width / 2}px ${at.y + at.height / 2}px`
  document.documentElement.animate(
    [
      {
        clipPath: `inset(0 0 ${Math.max(0, tall - at.height / size)}px 0 round ${24 / size}px)`,
        opacity: 0,
        transform: `translate(${at.x}px, ${at.y}px) scale(${size})`,
        transformOrigin: '0 0',
      },
      { opacity: 1, offset: 0.3 },
      { clipPath: 'inset(0 0 0 0 round 0px)', opacity: 1, transform: 'none', transformOrigin: '0 0' },
    ],
    { ...how, pseudoElement: '::view-transition-new(root)' },
  )
  document.documentElement.animate(
    [
      { transform: 'none', transformOrigin: middle },
      { transform: `scale(${Math.min(2.2, 1 / size)})`, transformOrigin: middle },
    ],
    { ...how, pseudoElement: '::view-transition-old(root)' },
  )
}

/** Moves what's drawn inside it. Still for somebody who doesn't want movement, and while nobody sees it. */
export function Alive({ children }: { children: ReactNode }) {
  const here = useRef<HTMLDivElement>(null)
  const router = useRouter()
  /** Says that the next page stands. This one is gone then. */
  const stands = useRef<() => void>(undefined)
  useLayoutEffect(() => () => stands.current?.(), [])
  useEffect(() => {
    const phone = here.current
    if (!phone || isStill()) return
    const isSeen = () => !document.hidden && !!phone.offsetParent
    const candle = price(phone)
    const turns = [sides, trades, lock, pay, small, start].map((made) => made(phone))
    // The widget whose turn it is comes nearer as a whole.
    const tiles = phone.querySelectorAll('.phone > a:not(.wide)')
    let next = 0
    const market = setInterval(() => isSeen() && candle(), MARKET)
    const beat = setInterval(() => {
      if (!isSeen()) return
      const turn = next++ % turns.length
      turns[turn]?.()
      near(tiles[turn], 1.05)
    }, BEAT)
    return () => {
      clearInterval(market)
      clearInterval(beat)
    }
  }, [])
  const open = (e: MouseEvent) => {
    const link = (e.target as Element).closest('a')
    if (!link || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    if (!document.startViewTransition || isStill()) return
    e.preventDefault()
    const at = (link.querySelector(':scope > i:only-of-type:first-child') ?? link).getBoundingClientRect()
    const root = document.documentElement
    root.classList.add('opens')
    const way = document.startViewTransition(
      () =>
        new Promise<void>((done) => {
          stands.current = done
          router.push(link.pathname + link.hash)
        }),
    )
    // The screen stands still until the next page is there. On a slow line it opens without the movement.
    const slow = setTimeout(() => way.skipTransition(), WAITS)
    way.updateCallbackDone.finally(() => clearTimeout(slow))
    way.ready.then(() => growFrom(at)).catch(() => {})
    way.finished.finally(() => root.classList.remove('opens'))
  }
  return (
    <div className="phone" ref={here} onClickCapture={open}>
      {children}
    </div>
  )
}
