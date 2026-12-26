/** What one of a coin costs, in the one chip under the number, with a ring that empties until it's asked again. */
import { SWAP } from '@stillmine/core/config'
import { ltr } from '@stillmine/core/say'
import type { CSSProperties } from 'react'
import { costs } from './says.ts'

export const PriceChip = ({
  of: p,
  at,
  asks,
  still,
}: {
  of?: { give: string; get: string; gives: bigint; gets: bigint }
  /** When this price was read. */
  at: number
  asks?: boolean
  /** They're approving this one, so it isn't asked again. */
  still?: boolean
}) => (
  <span className="sc-chip">
    {p && (
      <>
        {!still && (
          <svg
            // Another price starts another round.
            key={at}
            className="sc-renews"
            data-asks={asks || undefined}
            viewBox="0 0 20 20"
            aria-hidden="true"
            style={{ '--fresh': `${SWAP.fresh}ms` } as CSSProperties}
          >
            <circle cx="10" cy="10" r="8" />
            <circle cx="10" cy="10" r="8" pathLength="100" />
          </svg>
        )}
        <span>{ltr(costs(p.give, p.get, p))}</span>
      </>
    )}
  </span>
)
