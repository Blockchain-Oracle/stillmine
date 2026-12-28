import { useLayoutEffect, useRef, useState } from 'react'

/** What scrolls it: the drawer it's in, or else the page. */
const roll = (at: Element | null) => at?.closest('.sh-box, .sc')

/**
 * Nobody says yes to something they weren't shown: whether the end of the page has been in sight.
 * `parts`: what's on it, in one word. When that changes, it's another page, and its end has to be in sight again.
 */
export function useWhole(parts = '') {
  const end = useRef<HTMLSpanElement>(null)
  const [saw, setSaw] = useState<string>()
  const seen = saw === parts
  const look = useRef(() => {})
  // Before it's painted, or the button would change its words in front of them.
  useLayoutEffect(() => {
    const at = end.current
    const page = roll(at)
    const foot = at?.nextElementSibling
    if (!at || !page || !foot || seen) return
    const looks = () => {
      if (at.getBoundingClientRect().top <= foot.getBoundingClientRect().top + 4) setSaw(parts)
    }
    look.current = looks
    looks()
    page.addEventListener('scroll', looks, { passive: true })
    const sizes = new ResizeObserver(looks)
    sizes.observe(page)
    // Something above it can still get smaller, and then all of it is in sight without a scroll.
    for (const part of at.parentElement?.children ?? []) sizes.observe(part)
    return () => {
      page.removeEventListener('scroll', looks)
      sizes.disconnect()
    }
  }, [seen, parts])
  const down = () => {
    const page = roll(end.current)
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    page?.scrollBy({ top: page.clientHeight * 0.6, behavior: still ? 'auto' : 'smooth' })
    // Where there's nothing to scroll, no scroll says so.
    look.current()
  }
  return { end, seen, down }
}
