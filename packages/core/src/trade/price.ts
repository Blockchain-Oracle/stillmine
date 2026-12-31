/** What the coins cost at the market where long and short are settled, without Stellar's library, so any page can look. */
import { SIGNED_PRICES, TIME, TRADE, type TradeCoin } from '../config/index.ts'

export type SaidPrice = {
  price: string
  timestamp: number
  round_id: number
  publisher: string
  signature: string
}
/** The newest ones there are. It's one answer for every coin. */
export async function latestPrices(signal?: AbortSignal): Promise<Record<string, SaidPrice | undefined>> {
  const late = AbortSignal.timeout(TIME.request)
  const r = await fetch(`${SIGNED_PRICES}/v1/latest`, {
    ...{ credentials: 'omit', referrerPolicy: 'no-referrer' },
    signal: signal ? AbortSignal.any([signal, late]) : late,
  })
  if (!r.ok) throw new Error(`Signed prices: ${r.status}`)
  return ((await r.json()) as { assets: Record<string, SaidPrice> }).assets
}

export type PricesNow = Partial<Record<TradeCoin, bigint>>
/** What each costs right now, to look at. A price nobody renewed for a minute isn't one: the market wouldn't take it. */
export async function pricesNow(signal?: AbortSignal): Promise<PricesNow> {
  const all = await latestPrices(signal)
  const now = Date.now() / 1_000
  return Object.fromEntries(
    (Object.keys(TRADE.coins) as TradeCoin[]).flatMap((on) => {
      const p = all[`${on}/USD`]
      return p && now - p.timestamp < OLD ? [[on, BigInt(p.price)] as const] : []
    }),
  )
}
/** Seconds, with room for a device whose clock is a little off. */
const OLD = 120
