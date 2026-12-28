/** From this page into the wallet. Our mark here is the one on the next, so it stays in sight and only moves over. */
import { hadFirstSight } from '@stillmine/ui/sight'
import { flushSync } from 'react-dom'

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
  return bottom > 40 && top < innerHeight - 40
}

/** `wallet`: the next page, on its way here. */
export async function goesOver(wallet: Promise<unknown>, open: () => void) {
  await Promise.race([wallet.catch(() => undefined), new Promise((d) => setTimeout(d, PATIENCE))])
  // The large one at the end comes before the small one in the header.
  const face = [...document.querySelectorAll<HTMLElement>('[data-face-here]')].reverse().find(inSight)
  if (face) face.style.viewTransitionName = 'face'
  // Our mark is open here already. It would close and open again.
  if (face?.dataset.faceHere === 'open') hadFirstSight()
  const { dataset } = document.documentElement
  dataset.goes = 'start'
  const moves = document.startViewTransition(async () => {
    flushSync(open)
    scrollTo({ top: 0, behavior: 'instant' })
    await theirs()
  })
  const over = () => void delete dataset.goes
  moves.finished.then(over, over)
}
