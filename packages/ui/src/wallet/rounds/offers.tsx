/** Rounds that can be joined now, on the pages that only show what there is: Home, Explore, and a coin's own page. */
import { t } from '@lingui/core/macro'
import { ROUND, ROUNDS, type RoundCoin } from '@stillmine/core/config'
import { curve, pointsOf, wavesUnder } from '@stillmine/core/market/waves'
import { closesAt, nextRound, roundName, type Side, type Sides } from '@stillmine/core/rounds/check'
import { timesFor } from '@stillmine/core/rounds/turns'
import { Down, Up } from '../../icons/bold.tsx'
import { Onward } from '../../icons/bold-market.tsx'
import { useMarket, useSaved } from '../bindings.tsx'
import { Subs } from '../explore/words.tsx'
import { useKept, useOpen } from '../frame.tsx'
import { useCandles } from '../market/asks.ts'
import { ThingLogo } from '../thing.tsx'
import { Part } from '../watch.tsx'
import { useNext } from './asks.ts'
import { leftOf, NextIn, useWhen } from './clock.ts'
import { TimeRing } from './time-ring.tsx'
import { briefOf, longOf, nameOf, SIDE, thingOf } from './words.ts'
import { times, useWritten } from './written.ts'
import './around.css'

const COINS = Object.keys(ROUND.coins) as RoundCoin[]
/** The one that's shown where there's room for one. */
const [FIRST, SHORTEST] = ['BTC' as const, 5]

/** Seconds in which one can still be joined. All five coins have the same clock. */
const useLeft = (minutes: number) =>
  useWhen((now) => Math.ceil(closesAt(nextRound(FIRST, minutes, now)) - now))
/** What's in the round of a coin that can be joined now, and what the coin costs. */
function useOffers(minutes: number) {
  const { data } = useNext(minutes)
  // It's another round as soon as this one closes.
  const opens = useWhen((now) => nextRound(FIRST, minutes, now).start)
  return (coin: RoundCoin): { usd: number | undefined; is: Sides } => {
    const one = data?.next.find((x) => x.name === roundName({ coin, minutes, start: opens }))
    return { usd: data?.coins[coin], is: { up: BigInt(one?.up ?? 0), down: BigInt(one?.down ?? 0) } }
  }
}
/** A side opens the round with it picked. */
function useJoin(minutes: number) {
  const open = useOpen()
  return (coin: RoundCoin, side?: Side) => open(`/round/${coin}/${minutes}`, side && { side })
}

/** What a side pays, as things stand. With nobody in yet there's nothing to say about that. */
function Both({ is, long, onSide }: { is: Sides; long?: boolean; onSide: (side: Side) => void }) {
  return (
    <span className="nx-both">
      {(['up', 'down'] as const).map((side) => {
        const [Icon, n] = [side === 'up' ? Up : Down, timesFor(is, side)]
        const pays = n && times(n)
        return (
          <button
            key={side}
            type="button"
            data-side={side}
            aria-label={pays ? t`${SIDE[side]} pays ${pays}` : SIDE[side]}
            onClick={() => onSide(side)}
          >
            <Icon size={long ? 18 : 16} />
            {long ? (
              <>
                {SIDE[side]}
                {pays && (
                  <em>
                    <i>{t`pays`} </i>
                    {pays}
                  </em>
                )}
              </>
            ) : (
              (pays ?? SIDE[side])
            )}
          </button>
        )
      })}
    </span>
  )
}

/** The size its line is drawn at. It's stretched to the card. */
const [WIDE, HIGH, WAVES, MINUTES] = [360, 92, 8, 30]
/** These two go with the seconds, and the card around them doesn't. */
const LeftRing = () => <TimeRing part={useLeft(SHORTEST) / (SHORTEST * 60)} how="next" />
/** On Home: the next one on Bitcoin, with its last half hour. */
export function NextCard() {
  const open = useOpen()
  const join = useJoin(SHORTEST)
  const { usd, is } = useOffers(SHORTEST)(FIRST)
  const { price } = useWritten()
  const { list } = useCandles(thingOf(FIRST), 1)
  const { data: market } = useMarket()
  const tint = market?.things.find((x) => x.id === thingOf(FIRST))?.tint ?? '#f7931a'
  const line = (list ?? []).slice(-MINUTES).map((c) => c[4])
  const points = line.length > 1 ? pointsOf(usd ? [...line, usd] : line, WIDE, HIGH, 8, 34) : undefined
  const [name, long] = [nameOf(FIRST), longOf(SHORTEST)]
  return (
    <section aria-label={t`Up or Down`}>
      <Part name={t`Up or Down`} all={t`See all`} onAll={() => open('/explore/rounds')} />
      <div className="nx-card">
        <button type="button" className="nx-one" onClick={() => join(FIRST)}>
          <span className="wl-rung">
            <ThingLogo of={{ id: thingOf(FIRST), code: FIRST }} plain />
            <LeftRing />
          </span>
          <span className="sc-what">
            <b>{t`${name}, ${long}`}</b>
            <small>
              <NextIn minutes={SHORTEST} />
            </small>
          </span>
          {usd !== undefined && <strong>{price(usd)}</strong>}
        </button>
        <svg viewBox={`0 0 ${WIDE} ${HIGH}`} preserveAspectRatio="none" aria-hidden="true">
          {points &&
            wavesUnder(points, HIGH, WAVES).map(({ d, pale }) => (
              <path key={pale} d={d} stroke={tint} strokeOpacity={pale} />
            ))}
          {points && <path d={curve(points)} stroke="var(--color-ink)" strokeWidth="2.2" />}
        </svg>
        <Both is={is} long onSide={(side) => join(FIRST, side)} />
      </div>
    </section>
  )
}

/** On Explore's first page: a card for each coin. */
export function RoundCards({ onAll }: { onAll: () => void }) {
  const { network } = useSaved()
  const offers = useOffers(SHORTEST)
  const join = useJoin(SHORTEST)
  const { price } = useWritten()
  const left = useLeft(SHORTEST)
  if (!ROUNDS[network]) return null
  const until = leftOf(left)
  return (
    <section className="ex-part">
      <div className="hm-title nx-title">
        <h2>
          <button type="button" onClick={onAll}>
            {t`Up or Down`}
            <Onward size={16} />
          </button>
        </h2>
        <span>
          <TimeRing part={left / (SHORTEST * 60)} how="next" thick />
          {t`Next in ${until}`}
        </span>
      </div>
      <ul className="nx-cards">
        {COINS.map((coin) => {
          const { usd, is } = offers(coin)
          return (
            <li key={coin}>
              <button type="button" className="nx-who" onClick={() => join(coin)}>
                <ThingLogo of={{ id: thingOf(coin), code: coin }} plain />
                <span className="sc-what">
                  <b>{nameOf(coin)}</b>
                  <small>{usd === undefined ? <i className="ghost" /> : price(usd)}</small>
                </span>
              </button>
              <Both is={is} onSide={(side) => join(coin, side)} />
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** Explore's own page about them: every coin, in the length they pick. */
export function RoundList() {
  const [picked, setPicked] = useKept('length', `${SHORTEST}`)
  const minutes = Number(picked)
  const offers = useOffers(minutes)
  const join = useJoin(minutes)
  const { price } = useWritten()
  const left = useLeft(minutes)
  const until = leftOf(left)
  return (
    <>
      <Subs
        name={t`How long a round takes`}
        all={ROUND.minutes.map((m) => [`${m}`, briefOf(m)] as const)}
        now={picked}
        onPick={setPicked}
      />
      <section>
        <div className="nx-next">
          <TimeRing part={left / (minutes * 60)} how="next" thick />
          <span className="sc-what">
            <b>{t`Next round in ${until}`}</b>
            <small>{t`Higher or lower at the end?`}</small>
          </span>
        </div>
        <ul>
          {COINS.map((coin) => {
            const { usd, is } = offers(coin)
            return (
              <li key={coin} className="nx-row">
                <button type="button" className="nx-who" onClick={() => join(coin)}>
                  <ThingLogo of={{ id: thingOf(coin), code: coin }} plain />
                  <span className="sc-what">
                    <b>{nameOf(coin)}</b>
                    <small>{usd === undefined ? <i className="ghost" /> : price(usd)}</small>
                  </span>
                </button>
                <Both is={is} onSide={(side) => join(coin, side)} />
              </li>
            )
          })}
        </ul>
      </section>
    </>
  )
}

/** On a coin's own page. */
export function CoinRound({ coin }: { coin: RoundCoin }) {
  const join = useJoin(SHORTEST)
  const until = leftOf(useLeft(SHORTEST))
  return (
    <button type="button" className="cp-row" onClick={() => join(coin)}>
      <span className="cp-mark wl-ways">
        <Up size={17} />
        <Down size={17} />
      </span>
      <span>
        <b>{t`Up or Down`}</b>
        <small>{t`Next round in ${until}`}</small>
      </span>
      <Onward size={18} />
    </button>
  )
}
