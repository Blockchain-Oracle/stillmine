/** How many times, or how far: a row of marks that swells under the one they're on. Drag it, press it, or use the arrow keys. */
import { t } from '@lingui/core/macro'
import { ltr } from '@stillmine/core/say'
import { type CSSProperties, type KeyboardEvent, type PointerEvent, useRef } from 'react'

const KEYS: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }
/** The tallest under the finger, and lower with every one it's away. */
const tall = (off: number) => (off ? 0.3 + 0.42 * Math.exp(-(off * off) / 5) : 1)

export function Strip({
  now,
  most,
  says,
  note,
  label = t`Leverage`,
  writes = (n) => ltr(`${n}×`),
  spoken = writes,
  onNow,
}: {
  now: number
  most: number
  /** What that comes to, and what it means. Without it, the row is as wide as there's room. */
  says?: string
  note?: string
  /** What it's about, how each step of it is written, and how it's read out. */
  label?: string
  writes?: (n: number) => string
  spoken?: (n: number) => string
  onNow: (times: number) => void
}) {
  const row = useRef<HTMLSpanElement>(null)
  const holds = useRef(false)
  const all = Array.from({ length: most }, (_, k) => k + 1)
  const to = (n: number) => {
    const times = Math.max(1, Math.min(most, n))
    if (times === now) return
    navigator.vibrate?.(5)
    onNow(times)
  }
  const under = (e: PointerEvent) => {
    const at = row.current?.getBoundingClientRect()
    if (at?.width) to(1 + Math.floor(((e.clientX - at.left) / at.width) * most))
  }
  const ends = () => {
    holds.current = false
    row.current?.toggleAttribute('data-held', false)
  }
  return (
    <div className="lv-times" data-alone={!says || undefined}>
      {says && (
        <p>
          <b>{says}</b>
          <small>{note}</small>
        </p>
      )}
      <span
        ref={row}
        className="lv-strip"
        dir="ltr"
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={1}
        aria-valuemax={most}
        aria-valuenow={now}
        aria-valuetext={spoken(now)}
        style={{ '--n': most, '--k': now - 1 } as CSSProperties}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          holds.current = true
          row.current?.toggleAttribute('data-held', true)
          under(e)
        }}
        onPointerMove={(e) => holds.current && under(e)}
        onPointerUp={ends}
        onPointerCancel={ends}
        onKeyDown={(e: KeyboardEvent) => {
          const by = KEYS[e.key]
          if (!by) return
          e.preventDefault()
          to(now + by)
        }}
      >
        {all.map((n) => (
          <i
            key={n}
            data-on={n === now || undefined}
            style={{ '--h': tall(n - now).toFixed(3) } as CSSProperties}
          />
        ))}
        <s data-off={now < 3 || undefined}>{writes(1)}</s>
        <s data-last="" data-off={now > most - 2 || undefined}>
          {writes(most)}
        </s>
        <em>{writes(now)}</em>
      </span>
    </div>
  )
}
