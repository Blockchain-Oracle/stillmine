/**
 * A picture that goes from its place on one page to its place on the next. Both places are called "picture" in the
 * styles, and the browser moves it from one to the other.
 */
import { flushSync } from 'react-dom'

type Change = () => void | Promise<void>
const stays = () => !document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches

/** `change` is done when the new page stands there. */
function travel(change: Change) {
  if (stays()) return void change()
  // Pressed again before it's there, the first one is left out. That's no mistake.
  document.startViewTransition(change).ready.catch(() => undefined)
}
export const travels = (change: () => void) => travel(() => flushSync(change))

/** A browser goes back a moment after it's asked to. Longer than this, and it isn't going anywhere. */
const LATE = 400
const gone = (back: () => void) => () =>
  new Promise<void>((there) => {
    const was = window.location.href
    // The page is drawn by whoever else hears of it, so this comes after them.
    const came = () => setTimeout(there)
    window.addEventListener('popstate', came, { once: true })
    flushSync(back)
    if (window.location.href !== was) return came()
    setTimeout(there, LATE)
  })
export const travelsBack = (back: () => void) => travel(gone(back))

/** What's left of the page when it's in the plus, in pixels. */
const SMALL = 24
const plus = () => document.querySelector<HTMLElement>('.wl-plus')
const middle = () => {
  const r = plus()?.getBoundingClientRect()
  return r?.width ? ([r.left + r.width / 2, r.top + r.height / 2] as const) : undefined
}
/** A round goes on without its page. So the page becomes the plus, which shows it from then on, and comes out of it again. */
function through(way: 'in' | 'out', change: Change) {
  if (stays()) return void change()
  const html = document.documentElement
  const before = middle()
  html.dataset.goes = way
  const over = () => void delete html.dataset.goes
  const moves = document.startViewTransition(change)
  moves.finished.then(over, over)
  moves.ready.then(
    () => {
      const at = way === 'out' ? before : middle()
      if (!at) return
      const [x, y] = at
      const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
      const [all, small] = [far, SMALL].map((r) => `circle(${r}px at ${x}px ${y}px)`) as [string, string]
      const goes = html.animate(
        { clipPath: way === 'in' ? [all, small] : [small, all] },
        way === 'in'
          ? {
              ...{ duration: 420, easing: 'cubic-bezier(.5, 0, .2, 1)', fill: 'forwards' },
              pseudoElement: '::view-transition-old(root)',
            }
          : {
              ...{ duration: 460, easing: 'cubic-bezier(.4, 0, .1, 1)', fill: 'forwards' },
              pseudoElement: '::view-transition-new(root)',
            },
      )
      if (way === 'in')
        goes.finished.then(
          () =>
            void plus()?.animate(
              { scale: [1.16, 1] },
              { duration: 420, easing: 'cubic-bezier(.3, 1.5, .5, 1)' },
            ),
          () => undefined,
        )
    },
    () => undefined,
  )
}
export const intoPlus = (back: () => void) => through('in', gone(back))
export const outOfPlus = (go: () => void) => through('out', () => flushSync(go))
