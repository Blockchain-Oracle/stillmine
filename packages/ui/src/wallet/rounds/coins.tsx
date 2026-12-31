/** Every coin a round can be about, and what it costs now. */
import { t } from '@lingui/core/macro'
import { ROUND, type RoundCoin } from '@stillmine/core/config'
import { Page } from '../../icons/bold.tsx'
import { Onward } from '../../icons/bold-market.tsx'
import { ThingLogo } from '../thing.tsx'
import { useLine, useNext } from './asks.ts'
import { nameOf, thingOf } from './words.ts'
import { useWritten } from './written.ts'

const COINS = Object.keys(ROUND.coins) as RoundCoin[]

export function Coins({
  now,
  others,
  onPick,
  onPage,
}: {
  now: RoundCoin
  /** Only the ones they aren't looking at, on a card of their own. */
  others?: boolean
  onPick: (coin: RoundCoin) => void
  onPage?: () => void
}) {
  const { data } = useNext()
  const { price } = useWritten()
  const here = useLine(now)?.points.at(-1)?.usd
  const name = nameOf(now)
  return (
    <div className="ud-coins">
      {COINS.filter((c) => !others || c !== now).map((c) => {
        const usd = (c === now ? here : undefined) ?? data?.coins[c]
        return (
          <button
            key={c}
            type="button"
            aria-current={c === now ? 'true' : undefined}
            onClick={() => onPick(c)}
          >
            <ThingLogo of={{ id: thingOf(c), code: c }} plain />
            <em>{nameOf(c)}</em>
            {usd === undefined ? <i className="ghost" /> : <b>{price(usd)}</b>}
          </button>
        )
      })}
      {onPage && (
        <>
          <hr />
          <button type="button" onClick={onPage}>
            <span className="ud-page">
              <Page size={22} />
            </span>
            <em>{t`${name}’s own page`}</em>
            <Onward size={16} />
          </button>
        </>
      )}
    </div>
  )
}
