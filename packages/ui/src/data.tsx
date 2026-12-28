import { type NetworkId, TIME } from '@stillmine/core/config'
import { accountQuery, QUERY_DEFAULTS, SAVED_SHAPE } from '@stillmine/core/read/query'
import type { Around } from '@stillmine/core/read/view'
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister'
import { defaultShouldDehydrateQuery, onlineManager, QueryClient, useQuery } from '@tanstack/react-query'
import {
  type PersistQueryClientOptions,
  PersistQueryClientProvider,
} from '@tanstack/react-query-persist-client'
import { createStore, del, get, set } from 'idb-keyval'
import { type ReactNode, useEffect, useState, useSyncExternalStore } from 'react'

// The library assumes there's a connection until it hears otherwise. The device already knows.
onlineManager.setOnline(navigator.onLine)

const client = new QueryClient({ defaultOptions: QUERY_DEFAULTS })
/** Everything the page in front of them shows, asked for again now. Whether all of it came that came before. */
export async function askAgain(): Promise<boolean> {
  await client.refetchQueries({ type: 'active' })
  const shown = client.getQueryCache().findAll({ type: 'active' })
  return navigator.onLine && !shown.some(({ state }) => state.data !== undefined && state.status === 'error')
}
const store = createStore('stillmine', 'answers')
/** Amounts in the pool are whole numbers too long for plain text to keep, so they're written down as what they are. */
const whole = (_: string, v: unknown) => (typeof v === 'bigint' ? { whole: `${v}` } : v)
const back = (_: string, v: { whole?: string } | null) => (typeof v?.whole === 'string' ? BigInt(v.whole) : v)
const persister = createAsyncStoragePersister({
  key: 'cache',
  serialize: (c) => JSON.stringify(c, whole),
  deserialize: (c) => JSON.parse(c, back),
  storage: {
    getItem: (k) => get<string>(k, store).then((v) => v ?? null),
    setItem: (k, v: string) => set(k, v, store),
    removeItem: (k) => del(k, store),
  },
})
const persistOptions: Omit<PersistQueryClientOptions, 'queryClient'> = {
  persister,
  buster: SAVED_SHAPE,
  maxAge: Number.POSITIVE_INFINITY,
  // What somebody searched for is nobody's business tomorrow, and it's long.
  dehydrateOptions: { shouldDehydrateQuery: (q) => !q.meta?.passing && defaultShouldDehydrateQuery(q) },
}

/** Whether the last answers are still being read from this device. */
export { useIsRestoring } from '@tanstack/react-query'
export const DataProvider = ({ children }: { children: ReactNode }) => (
  <PersistQueryClientProvider client={client} persistOptions={persistOptions}>
    {children}
  </PersistQueryClientProvider>
)

export const useAccount = (network: NetworkId, address: string) => useQuery(accountQuery(network, address))

/** The time, moving once a block, and whether there's a connection. Lets "You're offline" show at once. */
export function useAround(): Around {
  const [now, tick] = useState(Date.now)
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), TIME.block)
    return () => clearInterval(id)
  }, [])
  const online = useSyncExternalStore(
    (changed) => onlineManager.subscribe(changed),
    () => onlineManager.isOnline(),
  )
  return { now, online }
}
