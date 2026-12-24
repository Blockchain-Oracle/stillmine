import { NETWORKS, type NetworkId, TIME } from '@stillmine/core/config'
import { type Account, keys, newer, ReadError, readAccount } from '@stillmine/core/read'
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister'
import { QueryClient, useQuery } from '@tanstack/react-query'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { createStore, del, get, set } from 'idb-keyval'
import type { ReactNode } from 'react'

/** Change this when the shape of a saved answer changes. Old ones are then dropped, not misread. */
const SHAPE = '1'

const client = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: TIME.block,
      // Saved answers never expire: after a month away, the last known balance still shows at once, with its date.
      gcTime: Number.POSITIVE_INFINITY,
      refetchInterval: TIME.refresh,
      // "Refused" won't change by asking again. A busy or missing network might.
      retry: (n, e) => n < 3 && !(e instanceof ReadError && e.problem === 'refused'),
    },
  },
})

const store = createStore('stillmine', 'answers')
const persister = createAsyncStoragePersister({
  key: 'cache',
  storage: {
    getItem: (k) => get<string>(k, store).then((v) => v ?? null),
    setItem: (k, v: string) => set(k, v, store),
    removeItem: (k) => del(k, store),
  },
})

export const DataProvider = ({ children }: { children: ReactNode }) => (
  <PersistQueryClientProvider
    client={client}
    persistOptions={{ persister, buster: SHAPE, maxAge: Number.POSITIVE_INFINITY }}
  >
    {children}
  </PersistQueryClientProvider>
)

export function useAccount(network: NetworkId, address: string) {
  return useQuery({
    queryKey: keys.account(network, address),
    queryFn: ({ signal }) => readAccount(NETWORKS[network], address, signal),
    enabled: address.length > 0,
    structuralSharing: (before, now) => newer(before as Account | undefined, now as Account),
  })
}
