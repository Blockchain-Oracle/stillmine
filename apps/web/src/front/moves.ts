/** What moves with the page. However many parts of it there are, they look once for each picture the screen draws. */
const all = new Set<() => void>()
let asked = 0
const look = () => {
  asked = 0
  for (const moves of all) moves()
}
const soon = () => {
  if (!asked) asked = requestAnimationFrame(look)
}

export interface Part {
  /** Measures everything again. */
  fits: () => void
  moves: () => void
}
/** `boxes`: whatever changes the measurements when it changes its size, as a sentence in another language does. */
export function follows({ fits, moves }: Part, boxes: Iterable<Element>): () => void {
  const changed = new ResizeObserver(() => {
    fits()
    soon()
  })
  for (const b of boxes) changed.observe(b)
  if (!all.size) addEventListener('scroll', soon, { passive: true })
  all.add(moves)
  fits()
  return () => {
    changed.disconnect()
    all.delete(moves)
    if (!all.size) removeEventListener('scroll', soon)
  }
}

export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
/** Arabic runs from the right. A scene is worked out from the left and turned over at the very end. */
export const turned = () => document.documentElement.dir === 'rtl'
