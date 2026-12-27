/** The money at an address that isn't a wallet here yet. Small and always loaded, so it's never missing between two pages. */

import { t } from '@lingui/core/macro'
import { holdings, pooled, worth } from '@stillmine/core/read/holdings'
import { homeQuery } from '@stillmine/core/read/query'
import type { Looking } from '@stillmine/core/wallet'
import { useQuery } from '@tanstack/react-query'
import { useAroundWallet, useHide, useMoney, usePool, useWallet } from './bindings.tsx'
import { Coins, Cross } from './drawn.tsx'
import { brief } from './pieces.tsx'
import { Money } from './scene.tsx'

/** What an address holds, asked the way Home asks. Anyone can read it, so it needs no key. */
export function useTheirs({ network, owner }: Pick<Looking, 'network' | 'owner'>) {
  const { server } = useAroundWallet()
  const { wallets } = useWallet()
  // Kept under the same name as Home's. Without its guard, a swap of theirs would read as money sent and received.
  const own = wallets.find((w) => w.network === network && w.owner === owner)
  const home = useQuery(homeQuery(server, network, owner, own?.guard))
  const pool = usePool(false, { network, owner, ...(own && { guard: own.guard }) })
  const waits = !!own && !pool.data && pool.isFetching && !pool.failureCount
  const data = waits ? undefined : home.data
  const list = data && holdings(data, [])
  return {
    ...{ data, list, busy: home.isFetching, again: () => void home.refetch() },
    failed: !home.data && home.isError,
    /** With what's in the pool, the same as on Home. Nothing when a price is missing, or the pool can't be read. */
    total: list && data && (!own || pool.data) && worth([...list, ...pooled(pool.data?.mine, data.prices)]),
  }
}

/** The money at an address, as big as it always is. It stays there while the work goes on below it. */
export function MoneyAt(at: Pick<Looking, 'network' | 'owner'>) {
  const { list, total } = useTheirs(at)
  const { money } = useMoney()
  const { hidden } = useWallet().prefs
  const hide = useHide()
  if (!list) return <span className="ghost sc-waits" role="status" aria-label={t`Loading your balance`} />
  const xlm = brief(list.find((h) => h.id === 'native')?.amount ?? '0')
  // Money can come while they're looking.
  return (
    <Cross of={hide(total === undefined ? xlm : money(total))}>
      {total === undefined ? (
        <Coins amount={hide(xlm)} code="XLM" />
      ) : (
        <Money usd={hidden ? undefined : total} says={t`Hidden`} />
      )}
    </Cross>
  )
}
