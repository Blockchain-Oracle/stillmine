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
/** Between the tray and what stays in sight over it. */
const GAP = 8
/** A page has gone where it's going by then. In milliseconds. */
const GLIDES = 700
/** A keyboard covers more than this. A browser's own bars don't. */
const KEYBOARD = 120

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export function useTray(
  page: RefObject<HTMLElement | null>,
  foot: RefObject<HTMLElement | null>,
  open: boolean,
) {
  const was = useRef(0)
  /** Makes room above a tray that's going to be this tall. */
  const fits = useRef<(tall: number) => void>(undefined)

  // Whatever changes in it, it goes from the one height to the other.
  useLayoutEffect(() => {
    const el = foot.current
    if (!el) return
    let going: Animation | undefined
    const grow = () => {
      if (going) return
      const [from, to] = [was.current, el.offsetHeight]
      was.current = to
      if (!from || Math.abs(to - from) < HARDLY) return
      fits.current?.(to)
      if (calm()) return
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
    const head = box.querySelector<HTMLElement>('.cp-head, .wl-top')
    const seen = window.visualViewport
    const [before, full] = [box.scrollTop, plot?.offsetHeight ?? 0]
    let put = before
    let went = -1
    let theirs = false
    let looks: ReturnType<typeof setTimeout> | undefined
    // Pressing the amount or typing halfway there stops it, so it goes on after that, unless they moved the page.
    const goes = (again = 3) => {
      box.scrollTo({ top: put, behavior: calm() ? 'auto' : 'smooth' })
      clearTimeout(looks)
      looks = setTimeout(() => {
        if (again && !theirs && Math.abs(box.scrollTop - put) > 2) goes(again - 1)
      }, GLIDES)
    }
    const moved = () => {
      theirs = true
    }
    const fit = (foots: number) => {
      const keys = !!seen && seen.scale === 1 && window.innerHeight - seen.height > KEYBOARD
      box.toggleAttribute('data-keys', keys)
      if (!plot || !says || !head) {
        // Nothing here gives way, so the page goes up until the end of what matters stands over the tray.
        const stays = box.querySelector<HTMLElement>('[data-stays]')
        if (!stays) return
        const end = stays.getBoundingClientRect().bottom - box.getBoundingClientRect().top + box.scrollTop
        put = Math.max(0, Math.round(end + GAP - (box.clientHeight - foots)))
        if (put === went) return
        went = put
        theirs = false
        return goes()
      }
      const top = head.offsetHeight
      const room = box.clientHeight - top - foots
      const tall =
        room > full + UNDER ? full : Math.max(LOW, Math.min(full, room - (room > BOTH ? UNDER : 6)))
      box.style.setProperty('--plot', `${tall}px`)
      // Where each of them is on the page, under its first line.
      const from = box.getBoundingClientRect().top + top - box.scrollTop
      const at = (of: HTMLElement) => of.getBoundingClientRect().top - from
      // The periods over the graph, whole or not at all.
      const over = at(plot) + (tall + UNDER > room ? 0 : tall + 6 - room)
      const [price, past] = [at(says), at(says) + says.offsetHeight]
      // The large price goes whole or not at all: then the small one stands beside the name.
      put = Math.max(0, over > price + 6 ? Math.max(over, past) : price)
      // Looking at something else by now, they stay there.
      if (put === went) return
      went = put
      theirs = false
      goes()
    }
    const turned = () => fit(el.scrollHeight)
    turned()
    fits.current = fit
    seen?.addEventListener('resize', turned)
    box.addEventListener('wheel', moved, { passive: true })
    box.addEventListener('touchmove', moved, { passive: true })
    return () => {
      fits.current = undefined
      clearTimeout(looks)
      box.removeEventListener('wheel', moved)
      box.removeEventListener('touchmove', moved)
      seen?.removeEventListener('resize', turned)
      box.toggleAttribute('data-keys', false)
      box.style.removeProperty('--plot')
      if (Math.abs(box.scrollTop - put) < 40)
        box.scrollTo({ top: before, behavior: calm() ? 'auto' : 'smooth' })
    }
  }, [open, page, foot])
}
