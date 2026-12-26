/** Dollars on their way here from another network. Our server sees them get further, and Stellar says when they're here. */
import type { Coming } from '@stillmine/core/across/coming'
import { TIME } from '@stillmine/core/config'
import { useQuery } from '@tanstack/react-query'
import { useAroundWallet, useSaved } from '../bindings.tsx'
import { comingKey } from './keys.ts'

/** Between two looks while something is coming. The live line is usually sooner. */
const LOOK = 10_000

/** What's on its way to this wallet. Only what our server really saw leaving there. */
export function useComing(): Coming[] {
  const { server } = useAroundWallet()
  const { network, owner } = useSaved()
  const { data } = useQuery({
    queryKey: comingKey(network, owner),
    queryFn: ({ signal }) => server.coming(network, owner, signal),
    staleTime: TIME.refresh,
    refetchInterval: ({ state }) => (state.data?.some(isOn) ? LOOK : false),
    ...{ retry: 1, meta: { passing: true } },
  })
  return data?.filter(isOn) ?? []
}
const isOn = (c: Coming) => c.state === 'asked' || c.state === 'left'
