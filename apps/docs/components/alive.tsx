'use client'
import { type ReactNode, useEffect, useRef } from 'react'
import { CANDLES, graph, placeOf, SHOWN, THREADS, thread, threadAt } from './moves'

/** A market never waits: so long until the next candle. */
const MARKET = 2600
/** Everything else takes turns, from the top down and then again: so long each has. */
const BEAT = 1400
/** Real things land a little too far and come back. */
const SPRING = 'cubic-bezier(0.3, 1.7, 0.5, 1)'
const pop = (part: Element | null | undefined, delay = 0) =>
  part?.animate([{ scale: 0 }, { scale: 1 }], { duration: 480, delay, easing: SPRING, fill: 'backwards' })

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

/** The next candle grows, and the graph makes room for it. */
function price(phone: Element) {
  const way = phone.querySelector<SVGGElement>('.candles > g')
  let last = SHOWN - 1
  return () => {
    if (!way || last + 1 >= CANDLES.length) return
    const was = placeOf(last)
    last += 1
    const is = placeOf(last)
    const between = (i: 0 | 1 | 2, by: number) => was[i] + (is[i] - was[i]) * by
    glide(600, (by) => {
      way.style.transform = graph([between(0, by), between(1, by), between(2, by)])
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
  return () =>
    arrows.forEach((arrow, i) => {
      const moves = [0, i ? 6 : -6, 0].map((by) => ({ translate: `0 ${by}px` }))
      arrow.animate(moves, { duration: 520, delay: i * 420, easing: 'ease-in-out' })
    })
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
      coin.style.top = `${threadAt(way, (THREADS - 1) / 2, turned) / 0.6}%`
    }
    const lands = () => {
      if (coin) coin.style.opacity = '0'
      friend?.animate([{ scale: 1 }, { scale: 1.18 }, { scale: 1 }], { duration: 420, easing: 'ease-out' })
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
    glide(1000, ride, lands)
  }
}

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

/** Moves what's drawn inside it. Still for somebody who doesn't want movement, and while nobody sees it. */
export function Alive({ children }: { children: ReactNode }) {
  const here = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const phone = here.current
    if (!phone || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const isSeen = () => !document.hidden && !!phone.offsetParent
    const candle = price(phone)
    const turns = [sides, trades, lock, pay, start].map((made) => made(phone))
    let next = 0
    const market = setInterval(() => isSeen() && candle(), MARKET)
    const beat = setInterval(() => {
      if (isSeen()) turns[next++ % turns.length]?.()
    }, BEAT)
    return () => {
      clearInterval(market)
      clearInterval(beat)
    }
  }, [])
  return (
    <div className="phone" ref={here}>
      {children}
    </div>
  )
}
