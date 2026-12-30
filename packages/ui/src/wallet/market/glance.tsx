/** The one they pressed, beside Explore's list on a computer: its price, its day, and one thing to do with it. */
import { plural, t } from '@lingui/core/macro'
import { AGO, buyOf, isSteady, type Thing } from '@stillmine/core/market'
import { locale, ltr, percent } from '@stillmine/core/say'
import type { ReactNode } from 'react'
import { Onward, Star, Starred } from '../../icons/bold-market.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useMoney, useSaved, useStars } from '../bindings.tsx'
import { goesDark } from '../scene.tsx'
import { StarButton, ThingLogo } from '../thing.tsx'
import { nameOf } from '../thing-names.ts'
import { Graph } from './graph.tsx'
import { weaves } from './tint.ts'
import './glance.css'

export function Glance({ of: it, onOpen }: { of: Thing; onOpen: () => void }) {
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
          <ThingLogo of={it} />
          <span>
            <b>{name}</b>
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
      {buy && buy !== 'elsewhere' ? (
        <Button onClick={onOpen}>{t`Buy`}</Button>
      ) : buy === 'elsewhere' ? (
        <>
          <Button onClick={() => [goesDark(), void wallet.turn('mainnet')]}>{t`Switch to Mainnet`}</Button>
          <p className="gl-not">{t`Not on Testnet`}</p>
        </>
      ) : (
        <Button quiet={starred} onClick={() => press(it.id)}>
          {starred ? <Starred size={20} /> : <Star size={20} />}
          {starred ? t`On your watchlist` : t`Add to watchlist`}
        </Button>
      )}
      <Known of={it} />
    </div>
  )
}
const NONE: never[] = []

function Known({ of: it }: { of: Thing }) {
  const { rough } = useMoney()
  const { holders = 0, rate } = it
  const many = new Intl.NumberFormat(locale(), { notation: 'compact' }).format(holders)
  const facts: [string, ReactNode][] = []
  if (rate) {
    const year = t`${ltr(percent(rate.own, 2))} a year`
    facts.push([rate.how === 'lent' ? t`Lent out, it pays` : t`Pays`, year])
  }
  if (it.volume >= 1) facts.push([t`Traded today`, rough(it.volume)])
  if (holders) facts.push([t`Held by`, plural(holders, { one: '# wallet', other: `${many} wallets` })])
  if (it.by) facts.push([t`Made by`, it.by])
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
