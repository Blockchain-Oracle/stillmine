/** A pill that slides under whichever is picked. Words are as long as their language makes them, so it's measured. */
import { type RefObject, useLayoutEffect } from 'react'

/** `picked`: how the picked one is found. `when`: what makes it another one, or moves it. */
export function useSlide(box: RefObject<HTMLElement | null>, picked: string, when: string) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: when another is picked, or the words change
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const fit = () => {
      const now = el.querySelector<HTMLElement>(picked)
      el.style.setProperty('--x', `${now?.offsetLeft ?? 0}px`)
      el.style.setProperty('--w', `${now?.offsetWidth ?? 0}px`)
      // None of them is, so there's nothing for it to stand under.
      el.toggleAttribute('data-none', !now)
      el.toggleAttribute('data-laid', true)
    }
    fit()
    const watch = new ResizeObserver(fit)
    watch.observe(el)
    return () => watch.disconnect()
  }, [when, picked])
}
