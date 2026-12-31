/** One thing of the market in a list: a coin, a stock or a rate, whether they own any of it or not. */
import { t } from '@lingui/core/macro'
import { moved, type Thing, thingOf } from '@stillmine/core/market'
import { curve, pointsOf } from '@stillmine/core/market/waves'
import { holdings } from '@stillmine/core/read/holdings'
import { realCoin } from '@stillmine/core/read/price'
import { useIsFetching, useQueryClient } from '@tanstack/react-query'
import { type CSSProperties, useState } from 'react'
import { useAround } from '../data.tsx'
import { Star, Starred } from '../icons/bold-market.tsx'
import xlm from '../logos/xlm.svg'
import { useAroundWallet, useHome, useMoney, useSaved, useWallet } from './bindings.tsx'
import { onlyPerp, perpAt } from './perps/at.ts'
import { Again, Letter, Logo, Moved } from './pieces.tsx'
import { nameOf } from './thing-names.ts'

/** Which of their coins it is, when they hold it: Circle's Testnet euro is the euro too. */
export function useTheirs() {
  const { network } = useSaved()
  const { actions } = useWallet()
  const { data: home } = useHome()
  const mine = home && holdings(home, actions)
  return (it: Thing) => mine?.find((h) => thingOf([it], realCoin(network, h.id) ?? ''))
}
/** Its page. One they hold opens as theirs, and one that nobody can buy on Stellar as its perp. */
export function useThingPage() {
  const { network } = useSaved()
  const theirs = useTheirs()
  return (it: Thing) => {
    const [its, perp] = [theirs(it), onlyPerp(network, it)]
    return perp && !its ? perpAt(perp) : `/coin/${its?.id ?? it.id}`
  }
}

/** Its own logo. `plain`: without the mark that says it's on Stellar. */
/** `mark`: only what stands on it, without its disc. */
export function ThingLogo({
  of: it,
  plain,
  mark,
}: {
  of: Pick<Thing, 'id' | 'code' | 'on'>
  plain?: boolean
  mark?: boolean
}) {
  const { server } = useAroundWallet()
  const [failed, setFailed] = useState(false)
  // In the same box as every other one, so it's as large as they are wherever it stands.
  if (it.id === 'native' && !mark)
    return (
      <span className="th-logo">
        <Logo id="native" code="XLM" />
      </span>
    )
  return (
    <span className="th-logo">
      {failed ? (
        <Letter of={it.code} />
      ) : (
        <span className="wl-logo">
          <img
            src={server.marketLogo(mark ? `mark:${it.id}` : it.id)}
            alt=""
            loading="lazy"
            onError={() => setFailed(true)}
          />
        </span>
      )}
      {it.on && !plain && (
        <i>
          <img src={xlm} alt="" />
        </i>
      )}
    </span>
  )
}

const MARKET = { queryKey: ['market'], exact: true }
/** In place of what the list would say, while there's no list. Offline it comes by itself, so there's nothing to press. */
export function NoPrices() {
  // It only looks on. Whatever watches a list that didn't come asks for it again the moment it appears.
  const cache = useQueryClient()
  const isFetching = useIsFetching(MARKET) > 0
  const { online } = useAround()
  return online ? (
    <Again
      busy={isFetching}
      onClick={() => void cache.refetchQueries(MARKET)}
    >{t`Couldn’t load prices.`}</Again>
  ) : (
    <p className="wl-from" role="status">{t`You’re offline. Prices come when you’re back.`}</p>
  )
}

/** How its price went today, in its own colour. Nothing, when nobody has a whole day of it. */
export const Spark = ({ of: it }: { of: Thing }) =>
  it.line.length > 1 ? (
    <svg className="th-spark" viewBox="0 0 64 32" aria-hidden="true">
      <path stroke={it.tint} d={curve(pointsOf([...it.line, it.usd], 64, 32))} />
    </svg>
  ) : (
    <span className="th-spark" />
  )

/** What a line about it says. */
export function ThingLine({ of: it }: { of: Thing }) {
  const { price } = useMoney()
  const { network } = useSaved()
  return (
    <>
      <ThingLogo of={it} />
      <span className="sc-what">
        <b>
          <span>{nameOf(it)}</span>
          {onlyPerp(network, it) && <em>{t`Perp`}</em>}
        </b>
        <small>{it.code}</small>
      </span>
      <Spark of={it} />
      <span className="wl-worth">
        <b>{price(it.usd)}</b>
        <Moved by={moved(it, '1D')} />
      </span>
    </>
  )
}

/** Keeps an eye on it, or stops. The row stays where it is, so a slip can be undone. */
export const StarButton = ({ on, name, onPress }: { on: boolean; name: string; onPress: () => void }) => (
  <button
    type="button"
    className="th-star"
    aria-pressed={on}
    aria-label={t`Keep ${name} on my watchlist`}
    onClick={onPress}
  >
    {on ? <Starred size={21} /> : <Star size={21} />}
  </button>
)

/** A row that opens it, with its star at the end. */
export const ThingRow = ({
  of: it,
  starred,
  onStar,
  onOpen,
}: {
  of: Thing
  starred: boolean
  onStar: () => void
  onOpen: () => void
}) => (
  <li className="th-row">
    <button type="button" className="sc-row" onClick={onOpen}>
      <ThingLine of={it} />
    </button>
    <StarButton on={starred} name={nameOf(it)} onPress={onStar} />
  </li>
)
/** Rows on their way, as tall as the ones that come. */
export const ThingsWait = ({ many, label }: { many: number; label: string }) => (
  <ul role="status" aria-label={label}>
    {Array.from({ length: many }, (_, i) => (
      // biome-ignore lint/suspicious/noArrayIndexKey: they're all the same, and never change places
      <li key={i} className="sc-row">
        <span className="ghost sc-logo" />
        <span className="ghost" style={{ width: 84 + ((i * 37) % 52), height: 16 } as CSSProperties} />
      </li>
    ))}
  </ul>
)
