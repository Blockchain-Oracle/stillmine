/** Money that leaves doesn't come back, so saying yes to it isn't a tap. Enter and Space do the same. */
import { type PointerEvent, useEffect, useRef, useState } from 'react'
import { Forth } from '../../icons/bold-more.tsx'
import { FaceId } from '../../icons.tsx'
import { Spinner } from '../../parts.tsx'
import { Cross } from '../drawn.tsx'

/** The knob and the room round it, in pixels, and how far of the way counts as all of it. */
const [KNOB, ENOUGH] = [64, 0.86]

export function Slide({
  says,
  busy,
  asks,
  off,
  onYes,
}: {
  says: string
  /** They said yes, and it's being answered. The knob waits at the end, and goes back if nothing came of it. */
  busy: boolean
  /** Their passkey is asking. */
  asks?: boolean
  off: boolean
  onYes: () => void
}) {
  const track = useRef<HTMLDivElement>(null)
  const from = useRef<number>(undefined)
  const [gone, setGone] = useState(false)
  const room = () => (track.current?.offsetWidth ?? 300) - KNOB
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
    if (x > room() * ENOUGH) yes()
    else put(0)
  }
  return (
    <div
      className="sl"
      ref={track}
      dir="ltr"
      data-gone={gone || undefined}
      data-off={(off && !busy) || undefined}
    >
      <span role="status">
        <Cross of={says}>
          <span>{says}</span>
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
        {!busy ? <Forth size={22} /> : asks ? <FaceId size={24} /> : <Spinner size={22} />}
      </button>
    </div>
  )
}
