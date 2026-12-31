/** Money that leaves doesn't come back, so saying yes to it isn't a tap. Enter and Space do the same. */
import { type PointerEvent, useEffect, useRef, useState } from 'react'
import { Forth } from '../../icons/bold-more.tsx'
import { ChevronRight, FaceId } from '../../icons.tsx'
import { Spinner } from '../../parts.tsx'
import { Cross } from '../drawn.tsx'

/** How far of the way counts as all of it. */
const ENOUGH = 0.86
/** Milliseconds the knob takes to show where it goes, after a tap that did nothing. */
const NUDGE = 520

export function Slide({
  says,
  busy,
  asks,
  off,
  tone,
  why,
  onYes,
}: {
  /** What it does, or why it can't now. */
  says: string
  /** They said yes, and it's being answered. The knob waits at the end, and goes back if nothing came of it. */
  busy: boolean
  /** Their passkey is asking. */
  asks?: boolean
  off: boolean
  /** Money that comes in is green, and what goes out is red. The third has a ring without a colour. */
  tone?: 'in' | 'out' | 'ink'
  /** `says` is why it can't be slid. That's read, so only the knob is faint. */
  why?: boolean
  onYes: () => void
}) {
  const track = useRef<HTMLDivElement>(null)
  const from = useRef<number>(undefined)
  const [gone, setGone] = useState(false)
  // The knob and the room round it are as wide as it's high.
  const room = () => (track.current ? track.current.offsetWidth - track.current.offsetHeight : 236)
  const put = (x: number) => track.current?.style.setProperty('--x', `${x}px`)
  const was = useRef(busy)
  // biome-ignore lint/correctness/useExhaustiveDependencies: `put` and `room` only read the track
  useEffect(() => {
    if (busy) {
      setGone(true)
      put(room())
    } else if (was.current) {
      setGone(false)
      put(0)
    }
    was.current = busy
  }, [busy])
  const yes = () => {
    if (gone || off || busy) return
    setGone(true)
    put(room())
    onYes()
  }
  const up = (e: PointerEvent) => {
    if (from.current === undefined || gone) return
    const x = e.clientX - from.current
    from.current = undefined
    delete track.current?.dataset.held
    // What it was slid for may have run out on the way. Then the knob goes back, and doesn't wait there for nothing.
    if (x > room() * ENOUGH && !off && !busy) yes()
    else put(0)
  }
  return (
    <div
      className="sl"
      ref={track}
      dir="ltr"
      data-gone={gone || undefined}
      data-off={(off && !busy) || undefined}
      data-way={tone}
      data-why={why || undefined}
      onPointerDown={(e) => {
        const el = track.current
        if (!el || off || gone || (e.target as Element).closest('button')) return
        el.dataset.nudge = ''
        setTimeout(() => delete el.dataset.nudge, NUDGE)
      }}
    >
      <span role="status">
        <Cross of={says}>
          <span dir="auto">{says}</span>
        </Cross>
      </span>
      <button
        type="button"
        aria-label={says}
        disabled={off || busy}
        onClick={(e) => e.detail === 0 && yes()}
        onPointerDown={(e) => {
          if (off || gone) return
          e.currentTarget.setPointerCapture(e.pointerId)
          from.current = e.clientX
          if (track.current) track.current.dataset.held = ''
        }}
        onPointerMove={(e) => {
          if (from.current !== undefined && !gone)
            put(Math.max(0, Math.min(room(), e.clientX - from.current)))
        }}
        onPointerUp={up}
        onPointerCancel={up}
      >
        {!busy ? (
          tone ? (
            <ChevronRight size={22} />
          ) : (
            <Forth size={22} />
          )
        ) : asks ? (
          <FaceId size={24} />
        ) : (
          <Spinner size={22} />
        )}
      </button>
    </div>
  )
}
