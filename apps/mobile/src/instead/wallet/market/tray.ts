/**
 * The foot of the page grows into the tray, and the graph makes room above it. How far it grows is measured here, and the
 * phone does the moving: the foot by itself, and the page in one go with it.
 */
import { type RefObject, useLayoutEffect, useRef } from 'react'
import { Keyboard, LayoutAnimation, Platform } from 'react-native'
import { isStill } from '../../../draw/moves.tsx'

/** As on the website: the graph is never lower than this, and the periods stay under it while there's room for both. */
const [LOW, UNDER, BOTH] = [150, 54, 330]
const moves = () => {
  if (!isStill()) LayoutAnimation.configureNext({ duration: 360, update: { type: 'easeOut' } })
}

export function useTray(
  page: RefObject<HTMLElement | null>,
  foot: RefObject<HTMLElement | null>,
  open: boolean,
) {
  const keys = useRef(false)
  /** The page on its way back, and its own again. */
  const back = useRef<() => void>(undefined)
  useLayoutEffect(() => {
    const [box, el] = [page.current, foot.current]
    if (!open || !box || !el) return
    // Opened again at once: what's measured now has to be the whole page.
    back.current?.()
    const plot = box.querySelector<HTMLElement>('.gr-plot')
    const says = box.querySelector<HTMLElement>('.gr-says')
    const head = box.querySelector<HTMLElement>('.cp-head, .wl-top')
    const [before, full] = [box.scrollTop, plot?.offsetHeight ?? 0]
    let put = before
    let has = 0
    // A short page can't go all the way up, so where it went is what counts when it closes.
    const goes = () => {
      box.scrollTo({ top: put, behavior: 'smooth' })
      put = box.scrollTop
    }
    // Where each of them is on the page, under its first line. Read while it stands still: halfway through a scroll the
    // phone says where things were, and not how far the page has gone.
    const from = box.getBoundingClientRect().top + (head?.offsetHeight ?? 0) - before
    const at = (of: HTMLElement | null) => (of?.getBoundingClientRect().top ?? 0) - from
    const [price, line] = [at(says), at(plot)]
    const past = price + (says?.offsetHeight ?? 0)
    const fit = () => {
      box.toggleAttribute('data-keys', keys.current)
      if (!plot || !says || !head) {
        const stays = box.querySelector<HTMLElement>('[data-stays]')
        if (!stays) return
        const end = stays.getBoundingClientRect().bottom - box.getBoundingClientRect().top + before
        put = Math.max(0, Math.round(end + 8 - (box.offsetHeight - el.offsetHeight)))
        return goes()
      }
      const top = head.offsetHeight
      const room = box.offsetHeight - top - el.offsetHeight
      const tall =
        room > full + UNDER ? full : Math.max(LOW, Math.min(full, room - (room > BOTH ? UNDER : 6)))
      if (Math.abs(tall - has) > 1) {
        has = tall
        moves()
        box.style.setProperty('--plot', `${Math.round(tall)}px`)
      }
      // The periods over the graph, whole or not at all.
      const over = line + (tall + UNDER > room ? 0 : tall + 6 - room)
      // The large price goes whole or not at all: then the small one stands beside the name.
      put = Math.max(0, over > price + 6 ? Math.max(over, past) : price)
      goes()
    }
    const watch = new ResizeObserver(fit)
    watch.observe(el)
    watch.observe(box)
    const ios = Platform.OS === 'ios'
    const is = (yes: boolean) => () => {
      keys.current = yes
      fit()
    }
    const told = [
      Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', is(true)),
      Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', is(false)),
    ]
    return () => {
      watch.disconnect()
      for (const t of told) t.remove()
      keys.current = false
      box.toggleAttribute('data-keys', false)
      // One step after the foot, as when it opened. The phone lays out everything in one movement, and the foot has its own
      // (`Grows`): moved by both, it jumped over the page and stayed a hundred points too high.
      const goes = () => {
        cancelAnimationFrame(next)
        back.current = undefined
        moves()
        box.style.removeProperty('--plot')
        if (Math.abs(box.scrollTop - put) < 40) box.scrollTo({ top: before, behavior: 'smooth' })
      }
      const next = requestAnimationFrame(goes)
      back.current = goes
    }
  }, [open, page, foot])
}
