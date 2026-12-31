/** On a coin's own page: the way to long and short on it, or to the one that's open. */
import { t } from '@lingui/core/macro'
import type { TradeCoin } from '@stillmine/core/config'
import { Onward, Trend } from '../../icons/bold-market.tsx'
import { useOpen } from '../frame.tsx'
import { MOST, perpAt } from './at.ts'
import { useTrades } from './mine.ts'
import { timesNow } from './sums.ts'
import { nameOf, timesOf } from './words.ts'
import './offers.css'

export function CoinPerp({ on }: { on: TradeCoin }) {
  const open = useOpen()
  const { data } = useTrades()
  const mine = data?.open.find((o) => o.on === on)
  const name = nameOf(on)
  const times = timesOf(mine ? timesNow(mine) : MOST)
  return (
    <button
      type="button"
      className="cp-row"
      onClick={() => open(perpAt(on), mine ? { trade: mine.id } : undefined)}
    >
      <span className="cp-mark">
        <Trend size={21} />
      </span>
      <span>
        <b className="cp-perp">
          <span>{t`Long or short ${name}`}</span>
          <em>{t`Perp`}</em>
        </b>
        <small>
          {!mine
            ? t`Up to ${times}, with USDC or Lumens`
            : mine.long
              ? t`You have a ${times} long open`
              : t`You have a ${times} short open`}
        </small>
      </span>
      <Onward size={18} />
    </button>
  )
}
