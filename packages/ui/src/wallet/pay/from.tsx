/** Which coin it is, while there's still an amount to type: the row under the number, and the others to choose from. */
import { t } from '@lingui/core/macro'
import type { Held } from '@stillmine/core/read/holdings'
import type { ReactNode } from 'react'
import { ChevronDown } from '../../icons.tsx'
import { Title } from '../frame.tsx'
import { CoinLine, Logo } from '../pieces.tsx'

/** It can only be pressed when there's another to pick. `children`: one more thing to do with the amount. */
export function From({
  coin: h,
  says,
  onPick,
  label,
  mark,
  children,
}: {
  coin: Pick<Held, 'id' | 'code' | 'name'>
  /** In place of the coin's own logo. */
  mark?: ReactNode
  says?: string
  onPick?: () => void
  /** What pressing it is for, when that isn't another coin. */
  label?: string
  children?: ReactNode
}) {
  const inside = (
    <>
      {mark ?? <Logo id={h.id} code={h.code} />}
      <span className="sc-what">
        <b>
          <span>{h.name}</span>
          {onPick && <ChevronDown size={18} />}
        </b>
        {says && <small>{says}</small>}
      </span>
    </>
  )
  return (
    <div className="sc-from">
      {onPick ? (
        <button
          type="button"
          className="sc-row"
          onClick={onPick}
          aria-label={[label ? `${h.name}. ${label}` : t`${h.name}. Change coin`, says]
            .filter(Boolean)
            .join('. ')}
        >
          {inside}
        </button>
      ) : (
        <span className="sc-row">{inside}</span>
      )}
      {children}
    </div>
  )
}

export const WhichCoin = ({
  of,
  now,
  onPick,
}: {
  of: Held[]
  now?: string
  onPick: (id: string) => void
}) => (
  <>
    <Title className="sc-title">{t`Which coin?`}</Title>
    <ul className="sc-list">
      {of.map((h) => (
        <li key={h.id}>
          <button
            type="button"
            className="sc-row"
            aria-current={h.id === now || undefined}
            onClick={() => onPick(h.id)}
          >
            <CoinLine of={h} />
          </button>
        </li>
      ))}
    </ul>
  </>
)
