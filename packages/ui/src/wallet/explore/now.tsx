/** "What's out there today?", in one look: is the market up or down, what moved, what pays, and what others just did. */
import { t } from '@lingui/core/macro'
import { type Ago, type MarketList, type Thing, thingOf } from '@stillmine/core/market'
import type { Span } from '@stillmine/core/read/price'
import { locale, percent } from '@stillmine/core/say'
import { useState } from 'react'
import { useAround } from '../../data.tsx'
import { Onward } from '../../icons/bold-market.tsx'
import { Spans, signed } from '../beside.tsx'
import { useMoney } from '../bindings.tsx'
import { useKept } from '../frame.tsx'
import { SAID } from '../over-time.ts'
import { brief } from '../pieces.tsx'
import { recordOf } from '../pieces-more.tsx'
import { RoundCards } from '../rounds/offers.tsx'
import { ThingLogo } from '../thing.tsx'
import { nameOf } from '../thing-names.ts'
import { Part } from '../watch.tsx'
import { type Listing, paying, RateRow } from './row.tsx'
import { hungOn, ranked } from './slope.ts'
import { SlopeLine } from './slope.tsx'

const SPANS: readonly Span[] = ['1D', '1W', '1M', '1Y']
const upSays: Record<Span, (n: number, all: number) => string> = {
  '1D': (n, all) => t`${n} of ${all} are up today`,
  '1W': (n, all) => t`${n} of ${all} are up this week`,
  '1M': (n, all) => t`${n} of ${all} are up this month`,
  '1Y': (n, all) => t`${n} of ${all} are up this year`,
}
const downSays: typeof upSays = {
  '1D': (n, all) => t`${n} of ${all} are down today`,
  '1W': (n, all) => t`${n} of ${all} are down this week`,
  '1M': (n, all) => t`${n} of ${all} are down this month`,
  '1Y': (n, all) => t`${n} of ${all} are down this year`,
}
const dotted: Record<Span, () => string> = {
  '1D': () => t`The dotted line is yesterday`,
  '1W': () => t`The dotted line is a week ago`,
  '1M': () => t`The dotted line is a month ago`,
  '1Y': () => t`The dotted line is a year ago`,
}

function Today({ things, onOpen }: { things: readonly Thing[] | undefined; onOpen: Listing['onOpen'] }) {
  const { price } = useMoney()
  const [ago, setAgo] = useKept<Span>('ago', '1D')
  const [held, setHeld] = useState<string>()
  const list = things && ranked(hungOn(things), ago satisfies Ago)
  const up = list?.filter(([, by]) => by >= 0).length ?? 0
  const all = list?.length ?? 0
  const on = list?.find(([it]) => it.id === held)
  return (
    <section className="ex-today">
      {on ? (
        <button type="button" className="ex-says" onClick={() => onOpen(on[0])}>
          <b>
            {nameOf(on[0])} <Onward size={17} />
          </b>
          <small>
            <span>{price(on[0].usd)}</span>{' '}
            <span data-tone={on[1] > 0 ? 'in' : 'out'}>{signed(on[1], percent)}</span> {SAID[ago]}
          </small>
        </button>
      ) : (
        <div className="ex-says" role="status">
          <b>
            {list
              ? up * 2 >= all
                ? upSays[ago](up, all)
                : downSays[ago](all - up, all)
              : t`Getting today’s prices`}
          </b>
          <small>{list ? dotted[ago]() : t`Everything starts at the dotted line`}</small>
        </div>
      )}
      <SlopeLine {...{ list, held, onOpen }} onHold={setHeld} />
      <Spans spans={SPANS} span={ago} onPick={(s) => [setAgo(s), setHeld(undefined)]} />
    </section>
  )
}

/** So many of each. The rest is a press away. */
const FEW = 3
export function Now({
  market,
  onEarn,
  onRounds,
  ...list
}: Listing & { market: MarketList | undefined; onEarn: () => void; onRounds: () => void }) {
  return (
    <>
      <Today things={market?.things} onOpen={list.onOpen} />
      <RoundCards onAll={onRounds} />
      {market && (
        <>
          <section className="ex-part">
            <Part name={t`Pays most`} all={t`See all`} onAll={onEarn} />
            <ul>
              {paying(market.things)
                .slice(0, FEW)
                .map((it) => (
                  <RateRow key={it.id} of={it} {...list} />
                ))}
            </ul>
          </section>
          <BigTrades market={market} />
        </>
      )}
    </>
  )
}

/** Somebody's large swap. Everybody can look it up, so a press opens Stellar's public record. */
function BigTrades({ market: { big, things } }: { market: MarketList }) {
  const { rough } = useMoney()
  const { now } = useAround()
  const some = big
    .flatMap((one) => {
      const [sold, bought] = [thingOf(things, one.sold), thingOf(things, one.bought)]
      return sold && bought && one.hash ? [{ ...one, sold, bought }] : []
    })
    .slice(0, FEW)
  if (!some.length) return null
  const when = (at: number) => {
    const ms = at * 1_000
    const same = new Date(ms).toDateString() === new Date(now).toDateString()
    return new Intl.DateTimeFormat(locale(), {
      ...(same ? {} : { day: 'numeric', month: 'short' }),
      ...{ hour: '2-digit', minute: '2-digit' },
    }).format(ms)
  }
  return (
    <section className="ex-part">
      <Part name={t`Big trades on Stellar`} />
      <ul>
        {some.map(({ hash, sold, bought, gave, got, usd, at }) => (
          <li key={hash}>
            <a className="sc-row ex-row" href={recordOf('mainnet', hash)} target="_blank" rel="noreferrer">
              <span className="ex-two">
                <ThingLogo of={sold} plain />
                <ThingLogo of={bought} plain />
              </span>
              <span className="sc-what">
                <b>
                  <span>{t`${brief(String(Math.round(gave)))} ${sold.code} for ${bought.code}`}</span>
                </b>
                <small>{`${brief(String(Math.round(got)))} ${bought.code}, ${when(at)}`}</small>
              </span>
              <span className="wl-worth">
                <b>{rough(usd)}</b>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}
