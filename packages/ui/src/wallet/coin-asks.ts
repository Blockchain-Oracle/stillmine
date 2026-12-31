/** What's asked about one coin: what it cost over time, what Stellar says about it, and our lists about its maker. */
import { NETWORKS } from '@stillmine/core/config'
import { findCoins, readCoin, readMaker } from '@stillmine/core/read/assets'
import type { Span } from '@stillmine/core/read/price'
import { chartOf } from '@stillmine/core/read/query'
import { useQuery } from '@tanstack/react-query'
import { useAroundWallet, useSaved } from './bindings.tsx'

const FRESH = 5 * 60_000

export function useChart(coin: string, span: Span, wanted = true) {
  const { server } = useAroundWallet()
  const { network } = useSaved()
  return useQuery({
    queryKey: ['chart', network, coin, span],
    queryFn: ({ signal }) => chartOf(server, network, coin, span, signal),
    enabled: wanted,
    ...{ staleTime: FRESH, refetchInterval: FRESH },
  })
}

/** Every coin with that name, the one behind a name and its maker, or all that a maker made. */
export function useFound(typed: string, wanted = true) {
  const { network } = useSaved()
  return useQuery({
    queryKey: ['coins', network, typed],
    queryFn: ({ signal }) => findCoins(NETWORKS[network], typed, signal),
    enabled: wanted && !!(readCoin(typed) || readMaker(typed)),
    ...{ staleTime: FRESH, meta: { passing: true } },
  })
}

/** Who made it. The lists are about Mainnet, so they say nothing on Testnet. */
export function useReported(issuer: string) {
  const { server } = useAroundWallet()
  const { network } = useSaved()
  return useQuery({
    queryKey: ['known', issuer],
    queryFn: async () => (await server.known(issuer)) ?? null,
    enabled: network === 'mainnet',
    // Adding waits for this, so it asks once more at most.
    ...{ refetchInterval: false, retry: 1, retryDelay: 300, meta: { passing: true } },
  })
}
