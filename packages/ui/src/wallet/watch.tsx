/** What they keep an eye on, on Home: whether they own any of it or not. */
import { t } from '@lingui/core/macro'
import type { Thing } from '@stillmine/core/market'
import { useState } from 'react'
import { useOnline } from '../data.tsx'
import { Onward } from '../icons/bold-market.tsx'
import { useMarket, useStars } from './bindings.tsx'
import { useOpen } from './frame.tsx'
import { NoPrices, ThingRow, ThingsWait, useThingPage } from './thing.tsx'
import { isLost } from './undone.tsx'

/** This many stand on Home. The rest is a press away. */
const SHOWN = 5
/** With fewer than that, these are offered beside them, in this order. */
const OFFERED = ['BTC', 'native', 'ETH', 'GOLD', 'SOL', 'TSLA']
const OFFERS = 2

/** A part of Home: its name, and the way to all of it. */
export const Part = ({ name, all, onAll }: { name: string; all?: string; onAll?: () => void }) => (
  <div className="hm-title">
    <h2>{name}</h2>
    {all && (
      <button type="button" onClick={onAll}>
        {all}
        <Onward size={14} />
      </button>
    )}
  </div>
)

/** On Testnet, once at the end of a page that has prices on it. */
export const From = () => <p className="wl-from">{t`You’re on Testnet. Prices are from Mainnet.`}</p>

export function Watchlist() {
  const market = useMarket()
  const { data } = market
  const online = useOnline()
  const [stars, press] = useStars()
  /** What was here when they came. It stays until they leave, so a star pressed by mistake can be pressed again. */
  const [came] = useState(stars)
  const open = useOpen()
  const pageOf = useThingPage()
  const byId = new Map(data?.things.map((it) => [it.id, it]))
  const some = (ids: readonly string[]) => ids.flatMap((id) => byId.get(id) ?? [])
  const kept = some(came).slice(0, SHOWN)
  const offered = some(OFFERED.filter((id) => !came.includes(id))).slice(
    0,
    Math.min(OFFERS, SHOWN - kept.length),
  )
  const row = (it: Thing) => (
    <ThingRow
      key={it.id}
      of={it}
      starred={stars.includes(it.id)}
      onStar={() => press(it.id)}
      onOpen={() => open(pageOf(it))}
    />
  )
  return (
    <section className="hm-watch" aria-label={t`Watchlist`}>
      <Part name={t`Watchlist`} all={t`See all`} onAll={() => open('/explore/coins')} />
      {data ? (
        <>
          {kept.length > 0 && <ul>{kept.map(row)}</ul>}
          {offered.length > 0 && (
            <>
              <p className="hm-hint">{t`Suggested`}</p>
              <ul>{offered.map(row)}</ul>
            </>
          )}
        </>
      ) : isLost(market, online) ? (
        <NoPrices />
      ) : (
        <ThingsWait many={SHOWN} label={t`Loading prices`} />
      )}
    </section>
  )
}
