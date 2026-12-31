/** The one they pressed, beside Explore's list on a computer: its price, its day, and one thing to do with it. */
import { plural, t } from '@lingui/core/macro'
import type { TradeCoin } from '@stillmine/core/config'
import { AGO, buyOf, isSteady, type Thing } from '@stillmine/core/market'
import { locale, ltr, percent } from '@stillmine/core/say'
import type { ReactNode } from 'react'
import { Bell, Down, Up } from '../../icons/bold.tsx'
import { Onward } from '../../icons/bold-market.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useMoney, useSaved, useStars } from '../bindings.tsx'
import { MOST } from '../perps/at.ts'
import { timesOf, wayOf } from '../perps/words.ts'
import { goesDark } from '../scene.tsx'
import { StarButton, ThingLogo } from '../thing.tsx'
import { nameOf } from '../thing-names.ts'
import { Graph } from './graph.tsx'
import { weaves } from './tint.ts'
import './glance.css'

export function Glance({
  of: it,
  perp,
  onOpen,
  onAlert,
  onWay,
}: {
  of: Thing
  /** It's about long and short on it, and not about having some. */
  perp?: TradeCoin | undefined
  onOpen: () => void
  onAlert: () => void
  onWay: (long: boolean) => void
}) {
  const { network } = useSaved()
  const { wallet } = useAroundWallet()
  const [stars, press] = useStars()
  const starred = stars.includes(it.id)
  const name = nameOf(it)
  const buy = buyOf(it, network)
  return (
    <div className="gl" style={weaves(it.tint)}>
      <div className="gl-name">
        <button type="button" onClick={onOpen}>
          <ThingLogo of={it} plain={!!perp} />
          <span>
            <b>
              {name}
              {perp && <em>{t`Perp`}</em>}
            </b>
            {it.code !== it.name && <small>{it.code}</small>}
          </span>
          <Onward size={16} />
        </button>
        <StarButton on={starred} name={name} onPress={() => press(it.id)} />
      </div>
      <Graph
        {...{ id: it.id, name, usd: it.usd, day: it.ago[AGO.indexOf('1D')] ?? undefined }}
        ghost={null}
        first={it.line ?? NONE}
        calm={!!it.on && it.id === it.on && it.on !== 'native'}
        steady={isSteady(it)}
        dots={NONE}
        only
      />
      {perp ? (
        <div className="gl-ways">
          {[true, false].map((long) => (
            <Button
              key={`${long}`}
              className="ud-side"
              data-side={long ? 'up' : 'down'}
              onClick={() => onWay(long)}
            >
              {long ? <Up size={18} /> : <Down size={18} />}
              {wayOf(long)}
            </Button>
          ))}
        </div>
      ) : buy && buy !== 'elsewhere' ? (
        <Button onClick={onOpen}>{t`Buy`}</Button>
      ) : buy === 'elsewhere' ? (
        <>
          <Button onClick={() => [goesDark(), void wallet.turn('mainnet')]}>{t`Switch to Mainnet`}</Button>
          <p className="gl-not">{t`Not on Testnet`}</p>
        </>
      ) : (
        <Button onClick={onAlert}>
          <Bell size={20} />
          {t`Alert me`}
        </Button>
      )}
      <Known of={it} perp={!!perp} />
    </div>
  )
}
const NONE: never[] = []

function Known({ of: it, perp }: { of: Thing; perp: boolean }) {
  const { rough } = useMoney()
  const { holders = 0, rate } = it
  const many = new Intl.NumberFormat(locale(), { notation: 'compact' }).format(holders)
  const facts: [string, ReactNode][] = []
  if (perp) facts.push([t({ message: 'Up to', context: 'So many times' }), timesOf(MOST)])
  if (rate && !perp) {
    const year = t`${ltr(percent(rate.own, 2))} a year`
    facts.push([rate.how === 'lent' ? t`Lent out, it pays` : t`Pays`, year])
  }
  if (it.volume >= 1) facts.push([t`Traded today`, rough(it.volume)])
  if (holders && !perp)
    facts.push([t`Held by`, plural(holders, { one: '# wallet', other: `${many} wallets` })])
  if (it.by && !perp) facts.push([t`Made by`, it.by])
  return (
    <dl className="gl-facts">
      {facts.map(([what, is]) => (
        <div key={what}>
          <dt>{what}</dt>
          <dd>{is}</dd>
        </div>
      ))}
    </dl>
  )
}
