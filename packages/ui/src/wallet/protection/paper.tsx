/**
 * A sheet of paper with 24 words, and whose they are. Our two lines are its frame. Covered, it's in the wallet's colour
 * with its face in the middle, and the same two lines open over the words for as long as it's held.
 */
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Face } from '../face.tsx'
import { frame, ring } from '../round.ts'
import './paper.css'

/** Milliseconds they hold it before it's open, and how long it takes to close. */
export const HOLD = 900
const SHUTS = 240
/** Round the face while it's covered. */
const LIES = 64
/** Only what's inside the frame is covered, this far from the edge. */
const OFF = 24

export function Paper({
  owner,
  name,
  open,
  cover,
  onShut,
  children,
}: {
  owner: string
  name: string
  /** Held, or open. */
  open?: boolean
  /** It can be covered at all. */
  cover?: boolean
  /** The cover is all the way over it again. */
  onShut?: () => void
  children: ReactNode
}) {
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const fit = () => setSize({ w: el.offsetWidth, h: el.offsetHeight })
    const watch = new ResizeObserver(fit)
    watch.observe(el)
    fit()
    return () => watch.disconnect()
  }, [])
  const { w, h } = size
  return (
    <div className="lf" ref={box}>
      {w > 0 && (
        <svg className="lf-frame" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
          {frame(w, h, 13).map((d, i) => (
            <path key={d.slice(0, 24)} d={d} data-second={!!i || undefined} />
          ))}
        </svg>
      )}
      <p className="lf-whose">
        <Face of={owner} name={name} size={30} />
        <b>{name}</b>
      </p>
      {children}
      {cover && w > 0 && <Cover {...{ owner, name, onShut }} w={w - OFF * 2} h={h - OFF * 2} open={!!open} />}
    </div>
  )
}

function Cover({
  w,
  h,
  open,
  owner,
  name,
  onShut,
}: {
  w: number
  h: number
  open: boolean
  owner: string
  name: string
  onShut: (() => void) | undefined
}) {
  const shut = useRef(onShut)
  shut.current = onShut
  const lines = useRef<(SVGPathElement | null)[]>([])
  const face = useRef<HTMLSpanElement>(null)
  /** How far it's open, from 0 to 1. */
  const at = useRef(0)
  useEffect(() => {
    const whole = `M0 0H${w}V${h}H0Z`
    const far = Math.hypot(w, h) * 0.62
    const draw = (part: number) => {
      at.current = part
      // Slowly at first, so letting go early shows next to nothing.
      const much = LIES + (far - LIES) * part ** 1.7
      const place = (r: number) => ({ x: w / 2, y: h / 2, w: r * 2, h: r * 2 })
      const [paint, one, two] = lines.current
      const hole = (much - 9) * Math.min(1, part * 7)
      const gone = part >= 1
      paint?.setAttribute('d', gone ? '' : hole > 0.5 ? whole + ring(place(hole), 0) : whole)
      one?.setAttribute('d', gone ? '' : ring(place(much), 0.1))
      two?.setAttribute('d', gone ? '' : ring(place(much), -0.1))
      face.current?.style.setProperty('opacity', `${Math.max(0, 1 - part * 6).toFixed(2)}`)
    }
    const to = open ? 1 : 0
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return draw(to)
    draw(at.current)
    if (at.current === to) return
    let last = performance.now()
    let frame = requestAnimationFrame(function step(time) {
      const gone = Math.max(0, time - last)
      last = time
      const part = open ? Math.min(1, at.current + gone / HOLD) : Math.max(0, at.current - gone / SHUTS)
      draw(part)
      if (part !== to) frame = requestAnimationFrame(step)
      else if (!open) shut.current?.()
    })
    return () => cancelAnimationFrame(frame)
  }, [open, w, h])
  return (
    <div className="lf-cover" aria-hidden="true">
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
        {['lf-paint', 'lf-one', 'lf-two'].map((is, i) => (
          <path
            key={is}
            className={is}
            fillRule="evenodd"
            ref={(el) => {
              lines.current[i] = el
            }}
          />
        ))}
      </svg>
      <span ref={face} className="lf-face">
        <Face of={owner} name={name} size={92} />
      </span>
    </div>
  )
}
