import type { NetworkId } from '@stillmine/core/config'
import { accountQuery, QUERY_DEFAULTS, SAVED_SHAPE } from '@stillmine/core/read/query'
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister'
import { QueryClient, useQuery } from '@tanstack/react-query'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { createStore, del, get, set } from 'idb-keyval'
import type { ReactNode } from 'react'

const client = new QueryClient({ defaultOptions: QUERY_DEFAULTS })
const store = createStore('stillmine', 'answers')
const persister = createAsyncStoragePersister({
  key: 'cache',
  storage: {
    getItem: (k) => get<string>(k, store).then((v) => v ?? null),
    setItem: (k, v: string) => set(k, v, store),
    removeItem: (k) => del(k, store),
  },
})
const persistOptions = { persister, buster: SAVED_SHAPE, maxAge: Number.POSITIVE_INFINITY }

export const DataProvider = ({ children }: { children: ReactNode }) => (
  <PersistQueryClientProvider client={client} persistOptions={persistOptions}>
    {children}
  </PersistQueryClientProvider>
)

export const useAccount = (network: NetworkId, address: string) => useQuery(accountQuery(network, address))
