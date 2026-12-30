/**
 * The one drawer. It floats off the edges of a phone and stands in the middle of a computer. Its height follows what's in
 * it, it can be pulled down, and what changes inside is a view: a drawer never opens another one.
 */
import { t } from '@lingui/core/macro'
import { type PointerEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Close } from '../icons/bold-more.tsx'
import { ArrowLeft } from '../icons.tsx'

/** Milliseconds it takes to go. As long as in the styles. */
const LEAVES = 260
/** Pulled this far, or a little and fast, it goes. In pixels, and pixels a millisecond. */
const [FAR, SOME, FAST] = [110, 30, 0.6]

export interface Shown {
  name: string
  /** Changes when what's in it does. */
  view: string
  /** Room for a list with something beside it. */
  wide?: boolean
  onBack?: () => void
  /** What was in it before this is over, so there's no arrow back to it. */
  last?: boolean
  /** Something in it is being answered, so it can't be waved away. */
  stays?: boolean
  /** Closing it does this, when that's more than going back to the page under it. */
  onShut?: () => void
  /** What's in it already says whose it is, larger. */
  plain?: boolean
  /** Something to type in, where the name would stand. On a phone it fills the page then, and a word leaves it. */
  field?: ReactNode
  /** Stands in the place of its name. */
  head?: ReactNode
  /** What's in it is its own piece of paper: no ground, no name, and it closes itself. */
  bare?: boolean
  /** How much of the page stays in sight. */
  dim?: 'light' | 'none'
  /** On a computer it stands over this one instead of in the middle. */
  over?: () => Element | null | undefined
  /** A round button beside the one that closes it. */
  also?: { name: string; mark: ReactNode; onPress: () => void } | undefined
  children: ReactNode
}
export function Sheet({
  of,
  stays,
  onClose,
}: {
  /** Nothing: it's closed. */
  of?: Shown
  /** While something in it is being answered, it can't be waved away. */
  stays?: boolean
  onClose: () => void
}) {
  const box = useRef<HTMLDialogElement>(null)
  const inside = useRef<HTMLDivElement>(null)
  const [there, setThere] = useState(!!of)
  // What it had stays in it while it goes.
  const last = useRef(of)
  if (of) last.current = of
  const now = last.current
  const open = !!of

  useEffect(() => {
    if (open) return setThere(true)
    const gone = setTimeout(() => {
      // Closing it, and not only taking it away, gives the keyboard its place back.
      box.current?.close()
      setThere(false)
    }, LEAVES)
    return () => clearTimeout(gone)
  }, [open])
  const shows = (open || there) && !!now
  useLayoutEffect(() => {
    const d = box.current
    if (shows && d && !d.open) d.showModal()
  }, [shows])
  // Its height is a number, so it can move from one view's to the next one's.
  // biome-ignore lint/correctness/useExhaustiveDependencies: another view is another height
  useLayoutEffect(() => {
    const [d, el] = [box.current, inside.current]
    if (!d || !el || !shows) return
    const fit = () => d.style.setProperty('--sheet', `${el.offsetHeight}px`)
    const watch = new ResizeObserver(fit)
    watch.observe(el)
    fit()
    return () => watch.disconnect()
  }, [shows, now?.view])

  useLayoutEffect(() => {
    const [d, el] = [box.current, shows && last.current?.over?.()]
    if (!d || !el) return
    const { left, width, top } = el.getBoundingClientRect()
    d.style.setProperty('--x', `${left + width / 2}px`)
    d.style.setProperty('--y', `${Math.max(24, top)}px`)
  }, [shows])

  // A phone's keyboard covers the page instead of shrinking it, so the drawer stands on it.
  useEffect(() => {
    const seen = window.visualViewport
    if (!shows || !seen) return
    const fit = () => {
      const covered = seen.scale === 1 ? window.innerHeight - seen.height - seen.offsetTop : 0
      box.current?.style.setProperty('--keys', `${covered > 120 ? Math.round(covered) : 0}px`)
    }
    fit()
    for (const e of ['resize', 'scroll']) seen.addEventListener(e, fit)
    return () => {
      for (const e of ['resize', 'scroll']) seen.removeEventListener(e, fit)
    }
  }, [shows])

  const shut = () => !stays && onClose()
  const pull = useRef<{ y: number; at: number }>(undefined)
  const put = (by: number) => box.current?.style.setProperty('--pull', `${by}px`)
  const move = (e: PointerEvent) => {
    if (!pull.current) return
    const by = e.clientY - pull.current.y
    put(by > 0 && !stays ? by : by / 6)
  }
  const drop = (e: PointerEvent) => {
    if (!pull.current) return
    const [by, ms] = [e.clientY - pull.current.y, e.timeStamp - pull.current.at]
    pull.current = undefined
    delete box.current?.dataset.held
    if (!stays && (by > FAR || (by > SOME && by / ms > FAST))) onClose()
    else put(0)
  }
  if (!shows) return null
  return (
    <dialog
      ref={box}
      className="sh"
      aria-label={now.name}
      data-leaves={!open || undefined}
      data-wide={now.wide || undefined}
      data-field={!!now.field || undefined}
      data-bare={now.bare || undefined}
      data-dim={now.dim}
      data-over={!!now.over || undefined}
      onCancel={(e) => {
        e.preventDefault()
        shut()
      }}
    >
      <button type="button" className="sh-away" tabIndex={-1} aria-hidden="true" onClick={shut} />
      <div className="sh-box">
        <div ref={inside} className="sh-in">
          {!now.bare && (
            <header
              className="sh-top"
              onPointerDown={(e) => {
                if ((e.target as Element).closest('button, form')) return
                e.currentTarget.setPointerCapture(e.pointerId)
                pull.current = { y: e.clientY, at: e.timeStamp }
                if (box.current) box.current.dataset.held = ''
              }}
              onPointerMove={move}
              onPointerUp={drop}
              onPointerCancel={drop}
            >
              {now.onBack && (
                <button type="button" className="sh-round" aria-label={t`Back`} onClick={now.onBack}>
                  <ArrowLeft size={22} />
                </button>
              )}
              {now.field ??
                (now.plain || now.head ? <span className="sh-gap">{now.head}</span> : <h2>{now.name}</h2>)}
              {now.also && (
                <button
                  type="button"
                  className="sh-round"
                  aria-label={now.also.name}
                  onClick={now.also.onPress}
                >
                  {now.also.mark}
                </button>
              )}
              {now.field ? (
                <button type="button" className="sh-cancel" onClick={shut}>
                  {t`Cancel`}
                </button>
              ) : (
                <button
                  type="button"
                  className="sh-round"
                  aria-label={t`Close`}
                  disabled={stays}
                  onClick={shut}
                >
                  <Close size={18} />
                </button>
              )}
            </header>
          )}
          <div key={now.view} className="sh-view">
            {now.children}
          </div>
        </div>
      </div>
    </dialog>
  )
}
