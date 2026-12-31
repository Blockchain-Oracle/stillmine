/** What a round is called: its coin, its side and its times. */
import { t } from '@lingui/core/macro'
import { ROUND, type RoundCoin } from '@stillmine/core/config'
import { time } from '@stillmine/core/read/view'
import { endsAt, type Round, type Side } from '@stillmine/core/rounds/check'
import { day, locale } from '@stillmine/core/say'

/** A brand's name is the same in every language. */
export const nameOf = (coin: RoundCoin) => ROUND.coins[coin].name
/** What the one list calls it, for its logo and its page. */
export const thingOf = (coin: RoundCoin) => (coin === 'XLM' ? 'native' : coin)

/** The coin of a round that a thing on the one list is, if it's one of them. */
export function coinOf(id: string): RoundCoin | undefined {
  const coin = id === 'native' ? 'XLM' : id
  return Object.hasOwn(ROUND.coins, coin) ? (coin as RoundCoin) : undefined
}

/** How long one runs, where there's room for two signs, and for whoever hears it. */
export const SHORT: Record<number, string> = { 5: '5m', 15: '15m', 60: '1h', 240: '4h', 1440: '1d' }
export function longOf(minutes: number): string {
  const [n, unit] = minutes < 60 ? [minutes, 'minute'] : minutes < 1_440 ? [minutes / 60, 'hour'] : [1, 'day']
  return new Intl.NumberFormat(locale(), { style: 'unit', unit, unitDisplay: 'long' }).format(n)
}
/** "5 min", "1 hour": for a row of words. */
export const briefOf = (minutes: number) => (minutes < 60 ? t`${minutes} min` : longOf(minutes))

export const SIDE: Record<Side, string> = {
  get up() {
    return t`Up`
  },
  get down() {
    return t`Down`
  },
}

/** "15:50 to 15:55". One that ends on another day says its day. */
export function timesOf(r: Round): string {
  const [from, to] = [r.start * 1_000, endsAt(r) * 1_000]
  const same = new Date(from).toDateString() === new Date(to).toDateString()
  return same ? t`${time(from)} to ${time(to)}` : t`${on(from)} to ${on(to)}`
}
const on = (at: number) => `${day(at, 'short')}, ${time(at)}`
