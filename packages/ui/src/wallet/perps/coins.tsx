/** Every coin they can go long or short on, the most traded first, and what each costs now. */
import { t } from '@lingui/core/macro'
import type { TradeCoin } from '@stillmine/core/config'
import { moved } from '@stillmine/core/market'
import { ltr, percent } from '@stillmine/core/say'
import { useMarket, useMoney } from '../bindings.tsx'
import { ThingLogo } from '../thing.tsx'
import { perpsOf } from './at.ts'
import { usePricesNow } from './live.ts'
import { nameOf } from './words.ts'

/** So many stand beside the one they look at. */
const SHOWN = 5

export function Coins({
  now,
  onPick,
  onAll,
}: {
  now: TradeCoin
  onPick: (on: TradeCoin) => void
  /** Only a few, without the one they're looking at, and this opens the rest. */
  onAll?: () => void
}) {
  const { data } = useMarket()
  const { price, rough } = useMoney()
  const live = usePricesNow()
  const all = perpsOf(data?.things ?? [])
  const shown = onAll ? all.filter((x) => x.on !== now).slice(0, SHOWN) : all
  return (
    <div className="ud-coins lv-coins">
      {shown.map(({ on, it }) => {
        const by = moved(it, '1D')
        const units = live?.[on]
        return (
          <button
            key={on}
            type="button"
            aria-current={on === now ? 'true' : undefined}
            onClick={() => onPick(on)}
          >
            <ThingLogo of={it} plain />
            <em>
              {nameOf(on)}
              {!onAll && <small>{t`${rough(it.volume)} today`}</small>}
            </em>
            <span>
              <b>{price(units ? Number(units) / 1e7 : it.usd)}</b>
              {by !== undefined && (
                <small data-way={by < 0 ? 'down' : 'up'}>
                  {ltr(`${by < 0 ? '−' : '+'}${percent(Math.abs(by))}`)}
                </small>
              )}
            </span>
          </button>
        )
      })}
      {onAll && (
        <button type="button" className="lv-all" onClick={onAll}>
          {t`All ${all.length}`}
        </button>
      )}
    </div>
  )
}
