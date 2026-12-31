/**
 * The ways beside each other. Each is a stack of twelve lines, one for a month, and what a way brings holds the lines
 * apart: they lie on each other where money lies still, and unfold where it grows.
 */
import { t } from '@lingui/core/macro'
import type { WayId } from '@stillmine/core/earn/ways'
import { ltr, percent } from '@stillmine/core/say'
import { type CSSProperties, type ReactNode, useEffect, useState } from 'react'
import { useWhole } from '../amount/rows.tsx'
import { useSaved } from '../bindings.tsx'
import { namesOf } from './names.ts'
import type { Places } from './places.ts'
import { NOTHING } from './places.ts'
import { WayLogo } from './way-logo.tsx'

export type Pick = WayId | 'now'
const MONTHS = Array.from({ length: 12 }, (_, m) => m)
/** One line of water, 56 wide. Each month's is a little further along. */
const WAVES = MONTHS.map((m) =>
  Array.from({ length: 15 }, (_, i) => {
    const y = 4 + 1.9 * Math.sin((i * 4 * Math.PI * 2) / 56 + m * 0.55)
    return `${i ? 'L' : 'M'}${i * 4} ${y.toFixed(2)}`
  }).join(''),
)
const STILL = 'M0 4H56'
/** Cut off, as every amount of theirs is: the number over the ways says the same one. */
const cents = (usd: number) => Math.floor(usd * 100 + 1e-6) / 100
/** A way that brings a little still moves a little. */
const LOWEST = 0.12

export function Columns({
  of,
  places,
  best,
  base,
  now,
  me,
  waits,
  stays,
  onPick,
}: {
  of: readonly WayId[]
  places: Places
  /** What the best of them brings: its stack is the tallest. */
  best: number
  /** The money it's about, in dollars. */
  base: number
  now: Pick
  /** Their wallet, by its own face or the coin's logo. */
  me: ReactNode
  waits: boolean
  /** While a tray stands over the page, this is what stays in sight above it. */
  stays: boolean
  onPick: (to: Pick) => void
}) {
  const { network } = useSaved()
  const whole = useWhole()
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const id = requestAnimationFrame(() => setOpen(true))
    return () => cancelAnimationFrame(id)
  }, [])
  const all: Pick[] = ['now', ...of]
  return (
    <fieldset className="ea-ways" aria-label={t`Where it could go`} data-stays={stays || undefined}>
      {all.map((id) => {
        const rate = id === 'now' ? 0 : places[id].rate
        const share = open && rate && rate > NOTHING ? Math.min(1, rate / Math.max(0.001, best)) : 0
        const brings = rate === undefined ? undefined : rate > NOTHING ? base * rate : 0
        const on = id === now
        const still = id === 'now' || (rate !== undefined && rate <= NOTHING)
        return (
          <button
            key={id}
            type="button"
            className="ea-way"
            data-is={id}
            aria-pressed={on}
            onClick={() => onPick(id)}
          >
            <span className="ea-lines" style={{ '--share': share.toFixed(4) } as CSSProperties}>
              {MONTHS.map((m) => (
                <svg
                  key={m}
                  viewBox="0 0 56 8"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                  style={
                    {
                      '--m': m,
                      // A straight line has nothing to flatten, and flattened to nothing it wouldn't be drawn.
                      '--amp': still ? 1 : share ? Math.max(LOWEST, Math.min(1, share * 1.4)).toFixed(3) : 0,
                    } as CSSProperties
                  }
                >
                  <path d={still ? STILL : WAVES[m]} />
                </svg>
              ))}
              <b>
                {brings === undefined
                  ? waits
                    ? ''
                    : '—'
                  : brings
                    ? ltr(`+${whole(brings >= 100 ? Math.round(brings) : cents(brings))}`)
                    : whole(0)}
              </b>
            </span>
            {id === 'now' ? me : <WayLogo id={id} />}
            <span className="ea-name">{id === 'now' ? t`Now` : namesOf(id, network).short}</span>
            <small>
              {id === 'now'
                ? t`lies still`
                : rate === undefined
                  ? waits
                    ? '…'
                    : '—'
                  : ltr(percent(Math.max(0, rate)))}
            </small>
          </button>
        )
      })}
    </fieldset>
  )
}
