/**
 * A wallet's face, large: first in lines, then filled with its colour. While a wallet is made, the outer lines are drawn
 * as its address is, the inner ones as it's protected, and the 56 marks round it turn into the letters of that address.
 */
import { type CSSProperties, memo, type ReactNode, useEffect, useMemo, useState } from 'react'
import { inkOf, ring, shapeOf } from '../shape.ts'
import './figure.css'

/** Lines in each of the two rings. As many as a small face has, so it's the same drawing. */
const COPIES = 7
/** An address has this many letters, and the ring as many marks. */
const LETTERS = 56
const TURNS = Array.from({ length: LETTERS }, (_, i) => (i * 360) / LETTERS)
/** How near to the next step its lines may come before that step is really done. */
const NEARLY = 0.94

/** How far a real piece of work is: which step it's in, and about how long that one takes. */
export interface Doing {
  at: number
  of: number
  ms: number
  /** It isn't going on now, so nothing is drawn ahead of what's done. */
  still?: boolean
}

/** `doing`: it's drawn that far. Without it, it's all there. */
export const Figure = memo(function Figure({
  of,
  doing,
  lit,
  badge,
  children,
}: {
  /** Nobody yet: only the marks are there. */
  of?: string | undefined
  doing?: Doing | undefined
  /** Nobody but its owner can move the money, and Stellar said so. */
  lit?: boolean
  /** Whose yes is waited for, on its edge. */
  badge?: ReactNode
  /** What stands in the middle of the marks while there's no face. */
  children?: ReactNode
}) {
  const lines = useMemo(() => {
    if (!of) return []
    const shape = shapeOf(of)
    return [...ring(shape, false, COPIES, true), ...ring(shape, true, COPIES, true)]
  }, [of])
  const { at = 1, of: steps = 1, ms = 0, still } = doing ?? {}
  // It starts from what's really done, so the next line is seen being drawn.
  const [begun, setBegun] = useState(!doing)
  useEffect(() => {
    const id = requestAnimationFrame(() => setBegun(true))
    return () => cancelAnimationFrame(id)
  }, [])
  const done = Math.min(1, at / steps)
  const ink = !doing ? 1 : !begun || still ? done : done + NEARLY / steps
  return (
    <span
      className="fg"
      data-face={of ? inkOf(of) : undefined}
      data-ink={of ? inkOf(of) : undefined}
      data-lit={lit || undefined}
      data-counts={(!of && !!doing) || undefined}
      data-still={still || undefined}
      style={{ '--ink': ink, '--ms': `${ms}ms`, '--lines': lines.length } as CSSProperties}
      aria-hidden="true"
    >
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <circle className="fg-disc" cx="100" cy="100" r="74" />
        <g className="fg-pencil" transform="translate(26 26) scale(1.48)">
          <path d={lines.join('')} />
        </g>
        <g className="fg-lines" transform="translate(26 26) scale(1.48)">
          {lines.map((d, i) => (
            <path key={d} d={d} pathLength={1} style={{ '--i': i } as CSSProperties} />
          ))}
        </g>
        <g className="fg-marks">
          {TURNS.map((turn, i) => (
            <g
              key={turn}
              transform={`rotate(${turn.toFixed(2)} 100 100)`}
              style={{ '--i': i } as CSSProperties}
            >
              <path d="M100 8.5V15" />
              {of && (
                <text x="100" y="15.4">
                  {of[i]}
                </text>
              )}
            </g>
          ))}
        </g>
      </svg>
      {children && <span className="fg-in">{children}</span>}
      {badge && <span className="fg-badge">{badge}</span>}
    </span>
  )
})
