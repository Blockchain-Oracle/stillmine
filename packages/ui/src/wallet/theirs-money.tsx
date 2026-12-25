/** The money at an address that isn't a wallet here yet. Small and always loaded, so it's never missing between two pages. */

import { t } from '@lingui/core/macro'
import { holdings, worth } from '@stillmine/core/read/holdings'
import { homeQuery } from '@stillmine/core/read/query'
import type { Looking } from '@stillmine/core/wallet'
import { useQuery } from '@tanstack/react-query'
import { useAroundWallet, useMoney } from './bindings.tsx'
import { brief } from './pieces.tsx'
import { Coins, Cross, Money } from './scene.tsx'

/** What an address holds, asked the way Home asks. Anyone can read it, so it needs no key. */
export function useTheirs({ network, owner }: Pick<Looking, 'network' | 'owner'>) {
  const { server } = useAroundWallet()
  return useQuery(homeQuery(server, network, owner))
}

/** The money at an address, as big as it always is. It stays there while the work goes on below it. */
export function MoneyAt(at: Pick<Looking, 'network' | 'owner'>) {
  const { data } = useTheirs(at)
  const { money } = useMoney()
  if (!data) return <span className="ghost sc-waits" role="status" aria-label={t`Loading your balance`} />
  const list = holdings(data, [])
  const total = worth(list)
  const xlm = brief(list.find((h) => h.id === 'native')?.amount ?? '0')
  // Money can come while they're looking.
  return (
    <Cross of={total === undefined ? xlm : money(total)}>
      {total === undefined ? <Coins amount={xlm} code="XLM" /> : <Money usd={total} />}
    </Cross>
  )
}
