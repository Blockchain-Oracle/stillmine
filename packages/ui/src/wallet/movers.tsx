/** What moved most today, on Home: a card for each, with its day on it. Where there are perps it's those, and each opens its own. */
import { t } from '@lingui/core/macro'
import { moved, type Thing } from '@stillmine/core/market'
import { curve, pointsOf, wavesUnder } from '@stillmine/core/market/waves'
import { ltr, percent } from '@stillmine/core/say'
import { hasTrades } from '@stillmine/core/trade/query'
import { useMarket, useMoney, useSaved } from './bindings.tsx'
import { useOpen } from './frame.tsx'
import { perpAt, perpOf, perpsOf } from './perps/at.ts'
import { ThingLogo, useThingPage } from './thing.tsx'
import { Part } from './watch.tsx'

const MOST = 6
/** A price that a few dollars can move isn't news. */
const TRADED = 500_000
/** The size a card's line is drawn at. It's stretched to the card's width. */
const [WIDE, HIGH, WAVES] = [146, 64, 6]

/** The ones that went furthest, up or down. */
export const moversOf = (things: readonly Thing[], most: number) =>
  things
    .filter((it) => it.volume > TRADED && !it.thin && it.line.length > 1 && moved(it, '1D') !== undefined)
    .sort((a, b) => Math.abs(moved(b, '1D') ?? 0) - Math.abs(moved(a, '1D') ?? 0))
    .slice(0, most)

export function Movers() {
  const { network } = useSaved()
  const { data } = useMarket()
  const { price } = useMoney()
  const open = useOpen()
  const pageOf = useThingPage()
  // Its room isn't kept: it's far down the page, and there's nothing here to wait for.
  if (!data) return null
  const perps = hasTrades(network)
  const some = perps ? perpsOf(data.things).map(({ it }) => it) : data.things
  return (
    <section aria-label={t`Moving most today`}>
      <Part
        name={t`Moving most today`}
        all={perps ? t`Perps` : t`See all`}
        onAll={() => (perps ? open('/explore/perps', { order: 'change' }) : open('/explore'))}
      />
      <ul className="hm-cards">
        {moversOf(some, MOST).map((it) => {
          const by = moved(it, '1D') ?? 0
          const perp = perpOf(network, it)
          const points = pointsOf([...it.line, it.usd], WIDE, HIGH, 6, 22)
          return (
            <li key={it.id}>
              <button type="button" onClick={() => open(perp ? perpAt(perp) : pageOf(it))}>
                <span>
                  <ThingLogo of={it} plain />
                  <b>{it.code}</b>
                </span>
                <strong data-tone={by > 0 ? 'in' : 'out'}>
                  {ltr(`${by > 0 ? '+' : '−'}${percent(Math.abs(by))}`)}
                </strong>
                <small>{price(it.usd)}</small>
                <svg viewBox={`0 0 ${WIDE} ${HIGH}`} preserveAspectRatio="none" aria-hidden="true">
                  {wavesUnder(points, HIGH, WAVES).map(({ d, pale }) => (
                    <path key={pale} d={d} stroke={it.tint} strokeOpacity={pale} />
                  ))}
                  <path d={curve(points)} stroke="var(--color-ink)" strokeWidth="2.2" />
                </svg>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
