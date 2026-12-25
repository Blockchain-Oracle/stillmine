/** The money at an address that isn't a wallet here yet. Small and always loaded, so it's never missing between two pages. */

import { t } from '@lingui/core/macro'
import { holdings, worth } from '@stillmine/core/read/holdings'
import type { Home } from '@stillmine/core/read/home'
import { homeQuery } from '@stillmine/core/read/query'
import type { Looking } from '@stillmine/core/wallet'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAroundWallet } from './bindings.tsx'
import { brief } from './pieces.tsx'
import { Coins, Money } from './scene.tsx'

/** What an address holds, asked the way Home asks. Anyone can read it, so it needs no key. */
export function useTheirs({ network, owner }: Pick<Looking, 'network' | 'owner'>) {
  const { server } = useAroundWallet()
  const cache = useQueryClient()
  return useQuery(homeQuery(server, network, owner, () => cache.getQueryData<Home>([network, owner, 'home'])))
}

/** The money at an address, as big as it always is. It stays there while the work goes on below it. */
export function MoneyAt(at: Pick<Looking, 'network' | 'owner'>) {
  const { data } = useTheirs(at)
  if (!data) return <span className="ghost sc-waits" role="status" aria-label={t`Loading your balance`} />
  const list = holdings(data, [])
  const total = worth(list)
  if (total !== undefined) return <Money usd={total} />
  return <Coins amount={brief(list.find((h) => h.id === 'native')?.amount ?? '0')} code="XLM" />
}
