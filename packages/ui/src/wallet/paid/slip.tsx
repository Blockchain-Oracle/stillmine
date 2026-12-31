/** A slip of paper out of the top edge: something happened while they were busy. A press opens it, and it leaves by itself. */
import { type PointerEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation } from 'wouter'
import { NEWS } from '../bindings.tsx'
import { tap, watched } from '../landing.ts'
import './paid.css'

/** Milliseconds it takes to go. As long as in the styles. */
export const LEAVES = 280
/** Pushed up this far, in pixels, it goes. */
const FAR = 18
/** One waits this long before it looks again whether the edge is free. */
const NEXT = 200

/** A drawer that's open keeps everything outside it from being pressed, or even seen. The stage has the wallet's colour. */
const top = () =>
  [...document.querySelectorAll<HTMLElement>('dialog[open]')].at(-1) ??
  document.querySelector('.wl-stage') ??
  document.body

/** One slip at a time comes out of that edge, whatever it's about. */
let out = false
/**
 * What's shown now, whether it's on its way out, and what sends it away. It waits until somebody is looking. `skips`: the
 * screen they're on by then says it already.
 */
export function useSlip<T>(news: T | undefined, skips?: () => boolean, onGone?: () => void) {
  const [now, setNow] = useState<T>()
  const [leaves, setLeaves] = useState(false)
  const last = useRef({ skips, onGone })
  last.current = { skips, onGone }
  useEffect(() => {
    if (!news) return
    let here = true
    let id: ReturnType<typeof setTimeout>
    const come = () => {
      if (!here) return
      if (last.current.skips?.()) return last.current.onGone?.()
      if (out) {
        id = setTimeout(come, NEXT)
        return
      }
      setLeaves(false)
      setNow(news)
      tap()
    }
    void watched().then(come)
    return () => {
      here = false
      clearTimeout(id)
    }
  }, [news])
  useEffect(() => {
    if (!now) return
    out = true
    return () => {
      out = false
    }
  }, [now])
  useEffect(() => {
    if (!now) return
    const gone = () => {
      setNow(undefined)
      last.current.onGone?.()
    }
    const id = setTimeout(() => (leaves ? gone() : setLeaves(true)), leaves ? LEAVES : NEWS)
    return () => clearTimeout(id)
  }, [now, leaves])
  return { now, leaves, away: () => setLeaves(true) }
}

/** `plain`: it says no amount that came, so its first line isn't in the colour of one. */
export function Slip({
  face,
  title,
  text,
  plain,
  leaves,
  onOpen,
  onAway,
}: {
  face: ReactNode
  title: ReactNode
  text: ReactNode
  plain?: boolean
  leaves: boolean
  onOpen: () => void
  onAway: () => void
}) {
  const [at] = useLocation()
  const [host, setHost] = useState(top)
  // The drawer it's in can close, or another one open.
  // biome-ignore lint/correctness/useExhaustiveDependencies: every drawer is in the address
  useEffect(() => {
    const id = setTimeout(() => setHost(top()), LEAVES)
    return () => clearTimeout(id)
  }, [at])
  const pull = useRef<number>(undefined)
  const box = useRef<HTMLButtonElement>(null)
  const move = (e: PointerEvent) => {
    if (pull.current === undefined) return
    const by = e.clientY - pull.current
    box.current?.style.setProperty('--pull', `${by < 0 ? by : by / 5}px`)
  }
  const drop = (e: PointerEvent) => {
    if (pull.current === undefined) return
    const by = e.clientY - pull.current
    pull.current = undefined
    box.current?.style.removeProperty('--pull')
    if (by < -FAR) onAway()
  }
  return createPortal(
    <div className="ar" role="status" data-leaves={leaves || undefined} data-plain={plain || undefined}>
      <button
        ref={box}
        type="button"
        onClick={onOpen}
        onPointerDown={(e) => {
          pull.current = e.clientY
        }}
        onPointerMove={move}
        onPointerUp={drop}
        onPointerCancel={drop}
      >
        {face}
        <span>
          <b>{title}</b>
          <small>{text}</small>
        </span>
      </button>
    </div>,
    host,
  )
}
