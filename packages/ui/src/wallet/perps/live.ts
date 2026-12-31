/**
 * What the coins cost this moment, at the market where long and short are settled. One answer has them all, so a page
 * and a list beside it ask only once. The same on the phone, which can't listen to a stream.
 */
import { toUnits } from '@stillmine/core/money'
import { type PricesNow, pricesNow } from '@stillmine/core/trade/price'
import { useQuery } from '@tanstack/react-query'
import { useAround } from '../../data.tsx'

/** Milliseconds. As often as the number is worth reading again, and how long one still says something. */
const [LOOKS, OLD] = [2_000, 30_000]

/** `every`: milliseconds between two looks, where it's not what they came for. */
export function usePricesNow(near = true, every = LOOKS): PricesNow | undefined {
  const { online } = useAround()
  const q = useQuery({
    queryKey: ['prices-now'],
    queryFn: ({ signal }) => pricesNow(signal),
    ...{ enabled: near && online, staleTime: LOOKS / 2, refetchInterval: every, retry: false },
    // A price is worth nothing tomorrow.
    meta: { passing: true },
  })
  return q.data && Date.now() - q.dataUpdatedAt < OLD ? q.data : undefined
}

/** One coin's, in dollars and in whole units. Where that market is silent, it's what our own list says. */
export function priceOf(now: bigint | undefined, listed: number | undefined) {
  if (now) return { usd: Number(now) / 1e7, units: now, live: true }
  return listed ? { usd: listed, units: toUnits(listed.toFixed(7)), live: false } : undefined
}
export type Live = NonNullable<ReturnType<typeof priceOf>>
