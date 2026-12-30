/** What a round is called: its coin, its side and its times. */
import { t } from '@lingui/core/macro'
import { ROUND, type RoundCoin } from '@stillmine/core/config'
import { time } from '@stillmine/core/read/view'
import { endsAt, type Round, type Side } from '@stillmine/core/rounds/check'
import { day } from '@stillmine/core/say'

/** A brand's name is the same in every language. */
export const nameOf = (coin: RoundCoin) => ROUND.coins[coin].name
/** What the one list calls it, for its logo and its page. */
export const thingOf = (coin: RoundCoin) => (coin === 'XLM' ? 'native' : coin)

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
