/** What they have of a coin: how much can be used, where the rest of it is, and what happened with it last. */
import { t } from '@lingui/core/macro'
import { fromUnits } from '@stillmine/core/money'
import { activity } from '@stillmine/core/read/activity'
import { fits } from '@stillmine/core/read/find'
import { type Held, pooled } from '@stillmine/core/read/holdings'
import { ltr } from '@stillmine/core/say'
import type { ReactNode } from 'react'
import { useAround } from '../../data.tsx'
import { Onward } from '../../icons/bold-market.tsx'
import { useHide, useHome, useMoney, usePool, useSaved, useWallet } from '../bindings.tsx'
import { lentAt } from '../earn/at.ts'
import { useOpen } from '../frame.tsx'
import { useHistory } from '../history.ts'
import { asPooled, brief, exact } from '../pieces.tsx'
import { Rows } from '../rows.tsx'

/** A few of its last ones. The rest is in Activity. */
const LAST = 5

export function Mine({ of: h, usd }: { of: Held; usd: number | undefined }) {
  const { now } = useAround()
  const { guard, network } = useSaved()
  const { actions } = useWallet()
  const { data: home } = useHome()
  const { pages } = useHistory()
  const { money } = useMoney()
  const hide = useHide()
  const open = useOpen()
  const pool = usePool().data
  const { id, code } = h
  const many = (units: bigint) => ltr(`${hide(exact(units))}\u00a0${code}`)
  const there = home ? pooled(pool, home.prices).filter((p) => p.id === id) : []
  const ofIt = activity(actions, pages?.rows ?? [], { now, only: fits({ coin: id }), guard })
  const last = [...ofIt.now, ...ofIt.months.flatMap((m) => m.items)].slice(0, LAST)
  return (
    <div className="cp-mine">
      <p>
        <b>{many(h.units)}</b>
        {usd !== undefined && <span>{hide(money(Number(fromUnits(h.units)) * usd))}</span>}
      </p>
      <dl>
        {h.going > 0n && <Line name={t`On its way out`}>{many(h.going)}</Line>}
        {h.kept > 0n && (
          <Line name={t`Stellar’s deposit`} under={t`On top of your balance, while this wallet is open`}>
            {many(h.kept)}
          </Line>
        )}
      </dl>
      {there.map((p) => (
        <button
          key={p.as + (p.vault ?? '')}
          type="button"
          className="cp-more"
          onClick={() =>
            p.as === 'lent'
              ? open(`/way/${p.vault ?? lentAt(network, p.id)}`)
              : open('/earn', { half: 'borrow', asks: Date.now() })
          }
        >
          <span>
            <b>{asPooled(p)}</b>
          </span>
          <span>{ltr(`${hide(brief(String(Number(p.units) / 1e7)))}\u00a0${code}`)}</span>
          <Onward size={16} />
        </button>
      ))}
      {last.length > 0 && (
        <section>
          <div>
            <h3>{t`Latest`}</h3>
            <button type="button" onClick={() => open('/activity', { picked: { coin: id } })}>
              {t`See all`}
            </button>
          </div>
          <Rows items={last} />
        </section>
      )}
    </div>
  )
}

const Line = ({ name, under, children }: { name: string; under?: string; children: ReactNode }) => (
  <div>
    <dt>
      {name}
      {under && <small>{under}</small>}
    </dt>
    <dd>{children}</dd>
  </div>
)
