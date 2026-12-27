/**
 * A picture that goes from its place on one page to its place on the next. Both places are called "picture" in the
 * styles, and the browser moves it from one to the other.
 */
import { flushSync } from 'react-dom'

/** `change` is done when the new page stands there. */
function travel(change: () => void | Promise<void>) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches)
    return void change()
  // Pressed again before it's there, the first one is left out. That's no mistake.
  document.startViewTransition(change).ready.catch(() => undefined)
}
export const travels = (change: () => void) => travel(() => flushSync(change))

/** A browser goes back a moment after it's asked to. Longer than this, and it isn't going anywhere. */
const LATE = 400
export const travelsBack = (back: () => void) =>
  travel(
    () =>
      new Promise<void>((there) => {
        const was = window.location.href
        // The page is drawn by whoever else hears of it, so this comes after them.
        const came = () => setTimeout(there)
        window.addEventListener('popstate', came, { once: true })
        flushSync(back)
        if (window.location.href !== was) return came()
        setTimeout(there, LATE)
      }),
  )
