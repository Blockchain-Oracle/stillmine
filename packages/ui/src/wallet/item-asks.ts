/** What's asked about one collectible: whether it can be sent, what's theirs at an address, and adding that. */
import type { Collectible } from '@stillmine/core/read/collectibles'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAroundWallet, useSaved } from './bindings.tsx'

interface Which {
  collection: string
  /** Some collections can't say what's whose. */
  number?: string
}

/** Whether the collection already lets this wallet send. One the guard holds itself needs no permission. */
export function useAllowed(i?: Collectible) {
  const { wallet } = useAroundWallet()
  const { network, owner } = useSaved()
  return useQuery({
    queryKey: [network, owner, 'gives', i?.collection, i?.held],
    queryFn: async () =>
      i?.held === 'guard' ||
      (await wallet.health({ kind: 'collection', collection: i?.collection ?? '' })).gives === true,
    enabled: !!i,
    refetchInterval: false,
    meta: { passing: true },
  })
}

/** What of theirs is there. Nothing is added by looking. */
export function useSeen(which?: Which) {
  const { server } = useAroundWallet()
  const { network, owner, guard } = useSaved()
  return useQuery({
    queryKey: [network, owner, 'there', which?.collection, which?.number],
    queryFn: ({ signal }) =>
      server.seeCollectible(network, { owner, guard }, which ?? { collection: '' }, signal),
    enabled: !!which,
    ...{ refetchInterval: false, retry: 1, meta: { passing: true } },
  })
}

/** How many it found and added. */
export function useAdd() {
  const { server } = useAroundWallet()
  const { network, owner, guard } = useSaved()
  const client = useQueryClient()
  return async (which: Which) => {
    const found = await server.findCollectible(network, { owner, guard }, which)
    if (found) await client.invalidateQueries({ queryKey: [network, owner, 'items'] })
    return found
  }
}
