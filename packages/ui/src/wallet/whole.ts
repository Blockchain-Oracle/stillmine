import { useLayoutEffect, useRef, useState } from 'react'

/**
 * Nobody says yes to something they weren't shown: whether the end of the page has been in sight.
 * `parts`: what the page waits for, so its end is looked for again once that's there.
 */
export function useWhole(parts?: unknown) {
  const end = useRef<HTMLSpanElement>(null)
  const [seen, setSeen] = useState(false)
  // Before it's painted, or the button would change its words in front of them.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a longer list has to be looked at again
  useLayoutEffect(() => {
    const at = end.current
    const page = at?.closest('.wl-page, .sc')
    const foot = at?.nextElementSibling
    if (!at || !page || !foot || seen) return
    const look = () => at.getBoundingClientRect().top <= foot.getBoundingClientRect().top + 4 && setSeen(true)
    look()
    page.addEventListener('scroll', look, { passive: true })
    const sizes = new ResizeObserver(look)
    sizes.observe(page)
    return () => {
      page.removeEventListener('scroll', look)
      sizes.disconnect()
    }
  }, [seen, parts])
  const down = () => {
    const page = end.current?.closest('.wl-page, .sc')
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    page?.scrollBy({ top: page.clientHeight * 0.6, behavior: still ? 'auto' : 'smooth' })
  }
  return { end, seen, down }
}
