/** A square code for a camera. Always dark on light, in the dark theme too: some cameras can't read the reverse. */
import { type CSSProperties, useMemo } from 'react'
import { cells } from './cells.ts'

/** `more`: how many pixels its page needs beyond what Receive does. The code gives them up, never the address. */
export function Code({ text, name, more = 0 }: { text: string; name: string; more?: number }) {
  const { path, size } = useMemo(() => cells(text), [text])
  return (
    <div
      className="wl-code"
      role="img"
      aria-label={name}
      style={{ '--more': `${more}px`, '--squares': size } as CSSProperties}
    >
      <svg viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" aria-hidden="true">
        <path d={path} fill="currentColor" />
      </svg>
    </div>
  )
}
