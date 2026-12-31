/** What a person asks about the way they picked, before any money goes in. */
import { t } from '@lingui/core/macro'
import type { ReactNode } from 'react'
import { useAround } from '../../data.tsx'
import { Onward } from '../../icons/bold-market.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useNow, useSaved } from '../bindings.tsx'
import { goesDark } from '../scene.tsx'
import { namesOf } from './names.ts'
import type { Place } from './places.ts'
import { NOTHING } from './places.ts'

/** How it comes back, in a word. */
export const backFrom = (p: Place) =>
  p.way.by === 'noether' ? t`After half an hour` : p.how === 'coin' ? t`Sell it any time` : t`Any time`

export function Facts({
  place: p,
  empty,
  acts = true,
  onOpen,
  onIn,
  onAdd,
}: {
  place: Place
  /** There's no money to put in. */
  empty: boolean
  /** A tray beside it does the rest on a computer. */
  acts?: boolean
  onOpen: () => void
  onIn: () => void
  onAdd: () => void
}) {
  const { network } = useSaved()
  const { online } = useAround()
  const names = namesOf(p.id, network)
  if (p.rate !== undefined && p.rate <= NOTHING)
    return (
      <div className="ea-pick" key={p.id}>
        <p className="ea-nil">{t`Hardly anybody borrows Lumens, so they bring nothing here.`}</p>
      </div>
    )
  return (
    <div className="ea-pick" key={p.id}>
      <button type="button" className="ea-row" onClick={onOpen}>
        <span>
          <b>{names.name}</b>
          <small>{names.does}</small>
        </span>
        <Onward size={18} />
      </button>
      <dl className="ea-facts">
        <div>
          <dt>{t`Getting it back`}</dt>
          <dd>{backFrom(p)}</dd>
        </div>
        <div>
          <dt>{t`Who can change it`}</dt>
          <dd>{names.who}</dd>
        </div>
      </dl>
      {acts && (
        <Go place={p}>
          {empty ? (
            <Button disabled={!online} onClick={onAdd}>{t`Add money`}</Button>
          ) : (
            <Button disabled={!online || p.rate === undefined || !p.open} onClick={onIn}>
              {p.how === 'coin' ? t`Buy` : t`Put in`}
            </Button>
          )}
        </Go>
      )}
    </div>
  )
}

/** What's only there on Mainnet leads to Mainnet, and says so. */
export function Go({ place: p, children }: { place: Place; children: ReactNode }) {
  const { wallet } = useAroundWallet()
  useNow(60_000)
  if (p.how !== 'look') return children
  return (
    <div className="ea-there">
      <p>{t`It’s on Mainnet`}</p>
      <Button quiet onClick={() => [goesDark(), void wallet.turn('mainnet')]}>{t`Switch to Mainnet`}</Button>
    </div>
  )
}
