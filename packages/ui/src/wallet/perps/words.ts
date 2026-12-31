/** What a trade is called: its coin, which way it goes, and how many times. */
import { t } from '@lingui/core/macro'
import { TRADE, type TradeCoin } from '@stillmine/core/config'
import type { Trade } from '@stillmine/core/flow'
import { locale, ltr, percent } from '@stillmine/core/say'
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

/** "8%" and "12.3%": a digit after the point only while it says something. */
export const farOf = (part: number) =>
  part < 0.0005
    ? t`under ${ltr(percent(0.001))}`
    : ltr(
        new Intl.NumberFormat(locale(), {
          ...{ style: 'percent', maximumFractionDigits: part < 0.1995 ? 1 : 0 },
        }).format(part),
      )
/** "+$1.20", for money that was won or lost, to the nearest cent. */
export const signed = (n: number, says: (n: number) => string) =>
  Math.abs(n) < 0.005 ? says(0) : ltr(`${n < 0 ? '−' : '+'}${says(Math.round(Math.abs(n) * 100) / 100)}`)

/** What just happened with one, for a note on another page. */
export function didOf({ does, on, long }: Pick<Trade, 'does' | 'on' | 'long'>) {
  const name = nameOf(on)
  if (does === 'open') return long ? t`You’re long on ${name}` : t`You’re short on ${name}`
  if (does === 'close') return long ? t`Your ${name} long is closed` : t`Your ${name} short is closed`
  if (does === 'add') return long ? t`Money is in your ${name} long` : t`Money is in your ${name} short`
  return long ? t`Your ${name} long is changed` : t`Your ${name} short is changed`
}
