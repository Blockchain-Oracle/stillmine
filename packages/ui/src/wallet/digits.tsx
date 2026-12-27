/** An amount whose digits roll into place when it changes. */
import type { CSSProperties } from 'react'

export interface Sign {
  is: string
  /** What follows the point, and a currency's name after it: quieter, and as big as the rest. */
  quiet?: boolean
}
const COLUMN = '0123456789'.split('')
/** The last digits go first, this long apart. */
const APART = 26

/** `still`: it follows a finger, so it changes at once. Counted from the right, so the ones stay the ones when it grows. */
export const Digits = ({ signs, still }: { signs: Sign[]; still?: boolean }) => (
  <span className="hm-digits" dir="ltr" data-still={still || undefined} aria-hidden="true">
    {signs.map(({ is, quiet }, i) => {
      const from = signs.length - i
      return /^\d$/.test(is) ? (
        <span key={from} className="hm-digit" data-quiet={quiet || undefined}>
          <span
            className="hm-roll"
            style={{ '--to': -Number(is), '--late': `${Math.min(from, 8) * APART}ms` } as CSSProperties}
          >
            {COLUMN.map((n) => (
              <i key={n}>{n}</i>
            ))}
          </span>
          {/* Gives the column its width, and the line it stands on. */}
          <span className="hm-room">{is}</span>
        </span>
      ) : (
        <span key={`${from}${is}`} data-quiet={quiet || undefined}>
          {is}
        </span>
      )
    })}
  </span>
)
