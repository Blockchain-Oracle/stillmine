/** What they borrowed, how close it is to being paid back by a sale, and what Home says when it's close. */
import { t } from '@lingui/core/macro'
import { EARN, LEND, TIME } from '@stillmine/core/config'
import { badPrice, loanOf, rewardIds, sidesOf } from '@stillmine/core/earn/check'
import { fromUnits } from '@stillmine/core/money'
import { ltr } from '@stillmine/core/say'
import { useQuery } from '@tanstack/react-query'
import { useAroundWallet, useHome, useNow, usePool, usePoolPrices, useSaved } from '../bindings.tsx'
import { brief, codeOf } from '../pieces.tsx'

const XLM = 'native'

/** The loan and its two prices, for whoever has one or is about to. */
export function useLoan(when = true) {
  const { network } = useSaved()
  const { data: home } = useHome()
  const { data: pool } = usePool()
  const now = useNow(10_000)
  const { borrows } = LEND[network]
  const loan = loanOf(pool, borrows)
  const q = usePoolPrices(when)
  const [a, b] = [q.data?.[XLM], q.data?.[borrows]]
  const sides = sidesOf(pool, borrows, q.data)
  // Test money has no market of its own, so there's nothing to hold those prices against.
  const market = (coin: string) => (network === 'mainnet' ? home?.prices[coin]?.usd : undefined)
  const bad = q.data && (badPrice(a, market(XLM), now) ?? badPrice(b, market(borrows), now))
  return { loan, sides, borrows, unread: q.isError && !q.data, prices: q, noPrice: !!bad }
}

/** Said before any of it is sold. We only know while Stillmine is open, so nothing here claims that we watch. */
export const closeToSale = () => ({
  id: 'close',
  title: t`Some of your XLM may be sold soon`,
  text: t`Put down more, or pay back some`,
})

/** Said when they want to pay or swap more than is here, and the rest of it is lent. */
export function useAlsoLent(coin?: string) {
  const lent = usePool().data?.mine?.lent[coin ?? ''] ?? 0n
  const more = ltr(`${brief(fromUnits(lent))}\u00a0${codeOf(coin)}`)
  return lent > 0n ? t`${more} more is lent. Take it out first.` : undefined
}

/** What could be collected now. The pool keeps it for them after they took everything out. */
export function useRewards() {
  const { wallet } = useAroundWallet()
  const { network, owner } = useSaved()
  const { data: pool } = usePool(true)
  const ids = pool ? rewardIds(pool) : []
  const q = useQuery({
    queryKey: [network, owner, 'rewards', ids.join()],
    queryFn: () => wallet.rewards(ids),
    enabled: ids.length > 0,
    ...{
      staleTime: TIME.refresh,
      refetchInterval: TIME.pool,
      retry: 1,
      retryDelay: 300,
      meta: { passing: true },
    },
  })
  // A speck isn't worth a passkey.
  const units = q.data !== undefined && q.data < EARN.pays ? 0n : q.data
  return { ids, units, isError: q.isError }
}
