/** The way into the wallet. The face on this page is the one on the next, so it stays in sight and only moves over. */
import { t } from '@lingui/core/macro'
import { hadFirstSight } from '@stillmine/ui/sight'
import type { MouseEvent, ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { Link, useLocation } from 'wouter'

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Fetched as soon as somebody reaches for it, so it's there when they press. */
const wallet = () => import('../pages/wallet.tsx')
export const ready = () => void wallet().catch(() => undefined)

/** How long this page stays still for the next one, before it's changed without waiting. */
const PATIENCE = 1_200
const theirs = () =>
  new Promise<void>((done) => {
    const over = () => [clearTimeout(late), watch.disconnect(), done()]
    const look = () =>
      document.querySelector('.gt :is(.fg, .told), .hm-body, .wl .sc:not(.sc-opening)') && over()
    const late = setTimeout(() => over(), PATIENCE)
    const watch = new MutationObserver(look)
    watch.observe(document.body, { childList: true, subtree: true })
    look()
  })
const inSight = (e: Element) => {
  const { top, bottom } = e.getBoundingClientRect()
  return bottom > 80 && top < innerHeight - 80
}

export function useStart() {
  const [, go] = useLocation()
  return async (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button || calm() || !document.startViewTransition) return
    e.preventDefault()
    await Promise.race([wallet().catch(() => undefined), new Promise((d) => setTimeout(d, PATIENCE))])
    const face = [...document.querySelectorAll<HTMLElement>('[data-face-here]')].find(inSight)
    if (face) face.style.viewTransitionName = 'face'
    // Our mark is open here already. It would close and open again.
    if (face?.dataset.faceHere === 'open') hadFirstSight()
    const { dataset } = document.documentElement
    dataset.goes = 'start'
    const moves = document.startViewTransition(async () => {
      flushSync(() => go('/app'))
      scrollTo(0, 0)
      await theirs()
    })
    const over = () => void delete dataset.goes
    moves.finished.then(over, over)
  }
}

export function Start({
  small,
  quiet,
  children,
}: {
  small?: boolean
  quiet?: boolean
  children?: ReactNode
}) {
  const start = useStart()
  return (
    <Link
      href="/app"
      className="fr-button"
      data-small={small}
      data-quiet={quiet}
      onClick={start}
      onPointerEnter={ready}
      onFocus={ready}
    >
      {children ?? t`Start`}
    </Link>
  )
}
