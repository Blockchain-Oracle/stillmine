/** Collectibles: the ones this wallet holds, and which of them are shown. */
import type { Item } from '@stillmine/core/flow'
import { inNetwork } from '@stillmine/core/prefs'
import type { Collectible } from '@stillmine/core/read/collectibles'
import { useQuery } from '@tanstack/react-query'
import { useAroundWallet, useSaved, useWallet } from './bindings.tsx'

export const itemPath = (i: Pick<Item, 'collection' | 'number'>) =>
  `/item/${i.collection}/${encodeURIComponent(i.number)}`
export const markOf = (network: Parameters<typeof inNetwork>[0], i: Pick<Item, 'collection' | 'id'>) =>
  inNetwork(network, i.collection, i.id)

/** Our server reads the whole public log for them, so the first look can take a while. */
export function useItems(when = true) {
  const { server } = useAroundWallet()
  const { network, owner, guard } = useSaved()
  return useQuery({
    queryKey: [network, owner, 'items'],
    queryFn: ({ signal }) => server.collectibles(network, { owner, guard }, signal),
    enabled: when,
    // As often as our server asks Stellar again. This only runs while they're on the screen.
    refetchInterval: (q) => (q.state.data?.looking ? 3_000 : 15_000),
  })
}

/** What they see, what somebody sent uninvited, and what they put away. */
export function useSorted() {
  const { network } = useSaved()
  const { prefs } = useWallet()
  const q = useItems()
  const all = q.data?.items ?? []
  const is = (list: string[], i: Item) => list.includes(markOf(network, i))
  /** Nobody here asked for it or kept it, so its name and its words could be an advert, or worse. */
  const stranger = (i: Collectible) => !i.asked && !is(prefs.keptItems, i)
  return {
    ...q,
    stranger,
    shown: all.filter((i) => !is(prefs.hiddenItems, i) && !stranger(i)),
    strange: all.filter((i) => !is(prefs.hiddenItems, i) && stranger(i)),
    hidden: all.filter((i) => is(prefs.hiddenItems, i)),
  }
}
