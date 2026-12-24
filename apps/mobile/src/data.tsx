import { type NetworkId, TIME } from '@stillmine/core/config'
import { accountQuery, QUERY_DEFAULTS, SAVED_SHAPE } from '@stillmine/core/read/query'
import type { Around } from '@stillmine/core/read/view'
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister'
import { focusManager, onlineManager, QueryClient, useQuery } from '@tanstack/react-query'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import * as Network from 'expo-network'
import Storage from 'expo-sqlite/kv-store'
import { type ReactNode, useEffect, useState, useSyncExternalStore } from 'react'
import { AppState } from 'react-native'

// A phone has no "online" or "tab in front" of its own to tell the library about.
onlineManager.setEventListener((set) => {
  const { remove } = Network.addNetworkStateListener((s) =>
    set(s.isInternetReachable !== false && !!s.isConnected),
  )
  return remove
})
AppState.addEventListener('change', (s) => focusManager.setFocused(s === 'active'))

const client = new QueryClient({ defaultOptions: QUERY_DEFAULTS })
const persistOptions = {
  persister: createAsyncStoragePersister({ key: 'cache', storage: Storage }),
  buster: SAVED_SHAPE,
  maxAge: Number.POSITIVE_INFINITY,
}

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
