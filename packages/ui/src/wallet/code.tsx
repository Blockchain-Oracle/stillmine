/** A square code for a camera. Always dark on light, in the dark theme too: some cameras can't read the reverse. */
import { useMemo } from 'react'
import { encode } from 'uqr'

export function Code({ text, name }: { text: string; name: string }) {
  const { path, size } = useMemo(() => {
    const { data, size } = encode(text, { ecc: 'M', border: 0 })
    const path = data.flatMap((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : ''))).join('')
    return { path, size }
  }, [text])
  return (
    <div className="wl-code" role="img" aria-label={name}>
      <svg viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" aria-hidden="true">
        <path d={path} fill="currentColor" />
      </svg>
    </div>
  )
}
