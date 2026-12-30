/** What a trade is called: its coin, which way it goes, and how many times. */
import { t } from '@lingui/core/macro'
import { TRADE, type TradeCoin } from '@stillmine/core/config'
import { locale, ltr } from '@stillmine/core/say'
import type { Ended } from '@stillmine/core/trade/ended'

/** A brand's name is the same in every language. */
export const nameOf = (on: TradeCoin): string => TRADE.coins[on]

/** "5×", and "3.8×" once money was added. */
export const timesOf = (n: number) =>
  ltr(`${new Intl.NumberFormat(locale(), { maximumFractionDigits: 1 }).format(n)}×`)

export const wayOf = (long: boolean) => (long ? t`Long` : t`Short`)

/** "Bitcoin long, 5×". */
export function titleOf({ on, long, times }: { on: TradeCoin; long: boolean; times: number }) {
  const [name, how] = [nameOf(on), timesOf(times)]
  return long ? t`${name} long, ${how}` : t`${name} short, ${how}`
}

/** What closed it, in a word or two for a row. */
export const ENDS: Record<Ended['why'], string> = {
  get stop() {
    return t`Stop loss`
  },
  get profit() {
    return t`Take profit`
  },
  get end() {
    return t`Liquidated`
  },
  get self() {
    return t`Closed`
  },
}
