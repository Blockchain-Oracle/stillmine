/** What was bought and sold just now, and which side has more of it. New ones wait to be let in, so nothing jumps under a finger. */
import { plural, t } from '@lingui/core/macro'
import { NETWORKS } from '@stillmine/core/config'
import type { Thing } from '@stillmine/core/market'
import type { Traded } from '@stillmine/core/market/facts'
import { day, ltr, percent } from '@stillmine/core/say'
import { type CSSProperties, useEffect, useState } from 'react'
import { useAround } from '../../data.tsx'
import { Minus, Plus } from '../../icons/bold.tsx'
import { useMoney } from '../bindings.tsx'
import { Again } from '../pieces.tsx'
import { useTrades } from './asks.ts'
import { since, some } from './since.ts'

/** What's shown at first, and what a press adds. */
const SHOWN = 14
/** Under a cent. */
const CENT = 0.01
const keyOf = (one: Traded) => one.op ?? `${one.hash} ${one.at} ${one.units}`

export function Trades({ of: it }: { of: Thing }) {
  const { data, isError, isFetching, refetch } = useTrades(it.id)
  const { online, now } = useAround()
  const { money } = useMoney()
  const [all, setAll] = useState(SHOWN)
  /** The newest one they've let in. */
  const [top, setTop] = useState<string>()
  const newest = data?.list[0]
  useEffect(() => {
    if (newest) setTop((was) => was ?? keyOf(newest))
  }, [newest])
  if (!data)
    return isError && online ? (
      <Again busy={isFetching} onClick={() => void refetch()}>{t`Couldn’t load the trades.`}</Again>
    ) : !online ? (
      <p className="cp-soft">{t`You’re offline. The trades come when you’re back.`}</p>
    ) : (
      <section role="status" aria-label={t`Loading the trades`}>
        {[92, 118, 74, 104, 86, 110].map((width) => (
          <div key={width} className="cp-line">
            <span className="ghost tr-way" />
            <span className="ghost" style={{ width, height: 16, flex: 'none' }} />
          </div>
        ))}
      </section>
    )
  const { list, bought, sold, many, last } = data
  if (!list.length)
    return (
      <p className="cp-soft">
        {last ? t`Nobody has traded this since ${day(last * 1_000)}.` : t`Nobody has traded this.`}
      </p>
    )
  const from =
    top === undefined
      ? 0
      : Math.max(
          0,
          list.findIndex((one) => keyOf(one) === top),
        )
  const whole = bought + sold
  return (
    <section>
      {whole > 0 && (
        <div className="tr-sides">
          <p>
            <b data-way="up">{t`${percent(bought / whole, 0)} bought`}</b>
            <b data-way="down">{t`${percent(sold / whole, 0)} sold`}</b>
          </p>
          <span style={{ '--part': bought / whole } as CSSProperties} aria-hidden="true">
            <i />
            <i />
          </span>
          <small>
            {plural(many, {
              one: `${money(whole)} in the last trade`,
              other: `${money(whole)} in the last # trades`,
            })}
          </small>
        </div>
      )}
      {from > 0 && (
        <button type="button" className="tr-new" onClick={() => newest && setTop(keyOf(newest))}>
          {plural(from, { one: '# new', other: '# new' })}
        </button>
      )}
      {list.slice(from, from + all).map((one) => (
        <a
          key={keyOf(one)}
          className="cp-line"
          href={`${NETWORKS.mainnet.explorer}/${one.op ? `op/${one.op}` : `tx/${one.hash}`}`}
          target="_blank"
          rel="noreferrer"
        >
          <span className="tr-way" data-way={one.bought ? 'up' : 'down'}>
            {one.bought ? <Plus size={15} /> : <Minus size={15} />}
          </span>
          <span>
            <b>
              {one.bought
                ? t`Bought ${ltr(`${some(one.units)} ${it.code}`)}`
                : t`Sold ${ltr(`${some(one.units)} ${it.code}`)}`}
            </b>
            <small>{since(one.at * 1_000, now)}</small>
          </span>
          <span>{one.usd < CENT ? t`Under 1¢` : money(one.usd)}</span>
        </a>
      ))}
      {list.length > from + all && (
        <button type="button" className="tr-more" onClick={() => setAll((n) => n + SHOWN)}>
          {t`Show more`}
        </button>
      )}
    </section>
  )
}
