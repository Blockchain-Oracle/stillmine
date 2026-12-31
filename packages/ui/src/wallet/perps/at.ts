/** Where long and short on a coin has its page, and which coins have one. */
import { type NetworkId, TRADE, type TradeCoin } from '@stillmine/core/config'
import type { Thing } from '@stillmine/core/market'
import { tradeCoinOf } from '@stillmine/core/trade/check'
import { hasTrades } from '@stillmine/core/trade/query'

export const perpAt = (on: TradeCoin) => `/perp/${on}`
/** How many coins there are, and the most times. */
export const [MANY, MOST] = [Object.keys(TRADE.coins).length, TRADE.most]

/** Its perp here, when it has one. */
export const perpOf = (network: NetworkId, it: Pick<Thing, 'id'>) =>
  hasTrades(network) ? tradeCoinOf(it.id) : undefined
/** The same for a coin nobody can buy on Stellar: long or short is all that can be done with it, so that's its page. */
export const onlyPerp = (network: NetworkId, it: Pick<Thing, 'id' | 'on'>) =>
  it.on ? undefined : perpOf(network, it)

/** Every coin with one, the most traded first. */
export const perpsOf = (things: readonly Thing[]) =>
  things
    .flatMap((it) => {
      const on = tradeCoinOf(it.id)
      return on ? [{ on, it }] : []
    })
    .sort((a, b) => b.it.volume - a.it.volume)
