/**
 * The foot of a phone grows into the tray and shrinks back, and the graph makes room above it, so the price stays in
 * sight while somebody decides. Nothing lies over anything. The phone app has its own.
 */
import { type RefObject, useLayoutEffect, useRef } from 'react'

const GROWS = { duration: 380, easing: 'cubic-bezier(.22,1,.36,1)' }
/** A line more or less isn't worth a movement. In pixels. */
const HARDLY = 8
/** The graph is never lower than this, and the periods stand under it while there's room for both. */
const [LOW, UNDER, BOTH] = [150, 54, 330]
/** A keyboard covers more than this. A browser's own bars don't. */
const KEYBOARD = 120

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export function useTray(
  page: RefObject<HTMLElement | null>,
  foot: RefObject<HTMLElement | null>,
  open: boolean,
) {
  const was = useRef({ tall: 0, top: 0, plot: 0 })

  // Whatever changes in it, it goes from the one height to the other.
  useLayoutEffect(() => {
    const el = foot.current
    if (!el) return
    let going: Animation | undefined
    const grow = () => {
      if (going) return
      const [from, to] = [was.current.tall, el.offsetHeight]
      was.current.tall = to
      if (!from || Math.abs(to - from) < HARDLY || calm()) return
      going = el.animate(
        [
          { height: `${from}px`, overflow: 'hidden' },
          { height: `${to}px`, overflow: 'hidden' },
        ],
        GROWS,
      )
      const done = () => {
        going = undefined
        grow()
      }
      going.finished.then(done, () => undefined)
    }
    const watch = new ResizeObserver(grow)
    watch.observe(el)
    return () => {
      watch.disconnect()
      going?.cancel()
    }
  }, [foot])

  useLayoutEffect(() => {
    const [box, el] = [page.current, foot.current]
    if (!open || !box || !el) return
    const plot = box.querySelector<HTMLElement>('.gr-plot')
    const says = box.querySelector<HTMLElement>('.gr-says')
    const head = box.querySelector<HTMLElement>('.cp-head')
    const seen = window.visualViewport
    const [before, full] = [box.scrollTop, plot?.offsetHeight ?? 0]
    let put = before
    const fit = () => {
      const keys = !!seen && seen.scale === 1 && window.innerHeight - seen.height > KEYBOARD
      box.toggleAttribute('data-keys', keys)
      if (!plot || !says || !head) return
      const top = head.offsetHeight
      const room = box.clientHeight - top - el.scrollHeight
      const tall =
        room > full + UNDER ? full : Math.max(LOW, Math.min(full, room - (room > BOTH ? UNDER : 6)))
      box.style.setProperty('--plot', `${tall}px`)
      // Where each of them is on the page, under its first line.
      const from = box.getBoundingClientRect().top + top - box.scrollTop
      const at = (of: HTMLElement) => of.getBoundingClientRect().top - from
      const over = at(plot) + tall + 6 - room
      const [price, past] = [at(says), at(says) + says.offsetHeight]
      // The large price goes whole or not at all: then the small one stands beside the name.
      put = Math.max(0, over > price + 6 ? Math.max(over, past) : price)
      box.scrollTo({ top: put, behavior: calm() ? 'auto' : 'smooth' })
    }
    fit()
    seen?.addEventListener('resize', fit)
    return () => {
      seen?.removeEventListener('resize', fit)
      box.toggleAttribute('data-keys', false)
      box.style.removeProperty('--plot')
      if (Math.abs(box.scrollTop - put) < 40)
        box.scrollTo({ top: before, behavior: calm() ? 'auto' : 'smooth' })
    }
  }, [open, page, foot])
}
