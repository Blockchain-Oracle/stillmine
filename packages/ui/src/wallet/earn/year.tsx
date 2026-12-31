/** A bar for each week: how much it had earned by then, and will have if the rate stays. A finger says any of them. */
import { t } from '@lingui/core/macro'
import { day, locale } from '@stillmine/core/say'
import { type CSSProperties, type KeyboardEvent, type PointerEvent, useRef } from 'react'
import { useHide, useMoney } from '../bindings.tsx'
import { pastOf, WEEKS, weekAt, type Year } from './year.ts'

const BARS = Array.from({ length: WEEKS }, (_, k) => k)
const month = (at: number, year = false) =>
  new Date(at).toLocaleDateString(locale(), { month: 'short', ...(year && { year: 'numeric' }) })

export function Bars({
  of: y,
  now,
  held,
  onHold,
}: {
  of: Year
  now: number
  held: number | undefined
  onHold: (k: number | undefined) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const { money } = useMoney()
  const hide = useHide()
  const sum = (usd: number) => hide(money(usd)).replace('-', '−')
  const past = pastOf(y.since, now)
  const at = (k: number) => weekAt(k, past, now)
  const top = Math.max(1e-9, y.by(at(WEEKS - 1)))
  const puts = new Set(y.puts.map((p) => past - 1 - Math.floor((now - p) / (7 * 86_400_000))))
  const near = (e: PointerEvent) => {
    const r = box.current?.getBoundingClientRect()
    if (!r) return
    onHold(Math.max(0, Math.min(WEEKS - 1, Math.floor(((e.clientX - r.left) / r.width) * WEEKS))))
  }
  const keys = (e: KeyboardEvent) => {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]
    if (!by) return
    e.preventDefault()
    onHold(Math.max(0, Math.min(WEEKS - 1, (held ?? past - 1) + by)))
  }
  const k = held ?? past - 1
  const [first, last] = [at(0), at(WEEKS - 1)]
  const spans = new Date(first).getFullYear() !== new Date(last).getFullYear()
  return (
    <div className="ea-over" dir="ltr">
      <em data-off={held !== undefined || undefined}>{sum(y.by(last))}</em>
      <div
        ref={box}
        className="ea-year"
        role="slider"
        tabIndex={0}
        aria-label={t`What you had earned by a week, and what’s ahead`}
        aria-valuemin={0}
        aria-valuemax={WEEKS - 1}
        aria-valuenow={k}
        aria-valuetext={`${sum(y.by(at(k)))}, ${day(at(k))}`}
        data-hold={held !== undefined || undefined}
        onKeyDown={keys}
        onBlur={() => onHold(undefined)}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          near(e)
        }}
        onPointerMove={(e) => (e.pointerType === 'mouse' || held !== undefined) && near(e)}
        onPointerUp={(e) => e.pointerType !== 'mouse' && onHold(undefined)}
        onPointerCancel={() => onHold(undefined)}
        onPointerLeave={() => onHold(undefined)}
      >
        {BARS.map((i) => (
          <i
            key={i}
            style={
              { '--h': Math.max(0.03, Math.min(1, y.by(at(i)) / top)).toFixed(4), '--k': i } as CSSProperties
            }
            data-was={i < past || undefined}
            data-lit={(held !== undefined && i <= held) || undefined}
            data-put={puts.has(i) || undefined}
          />
        ))}
      </div>
      <div className="ea-axis" aria-hidden="true">
        {past > 3 && <span>{month(first)}</span>}
        <span data-now="" style={{ '--at': (past - 0.5) / WEEKS } as CSSProperties}>{t`Today`}</span>
        <span>{month(last, spans && past <= 3)}</span>
      </div>
    </div>
  )
}
