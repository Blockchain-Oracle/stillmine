/** Every coin that can be swapped here, the known ones apart from the ones that only share their name. */
import { FIRST_COINS, USDC } from '@stillmine/core/config'
import { KNOWN_THERE } from '@stillmine/core/read/trading'
import { useQuery } from '@tanstack/react-query'
import { useCallback } from 'react'
import { useAroundWallet, useListed, useSaved } from '../bindings.tsx'
import { codeOf } from '../pieces.tsx'

const HOUR = 3_600_000

export interface One {
  id: string
  code: string
  name?: string
  issuer?: string
}

/** The name of a coin whose maker is known. Nothing for any other: a name can be copied. */
export function useCoinName(): (id: string) => string | undefined {
  const { network } = useSaved()
  const listed = useListed(network === 'mainnet')
  return useCallback(
    (id) =>
      id === 'native'
        ? 'Stellar Lumens'
        : id === USDC[network]
          ? 'USD Coin'
          : (KNOWN_THERE[id]?.name ?? listed.get(id)?.name),
    [listed, network],
  )
}

export function useTraded() {
  const { network } = useSaved()
  const { server } = useAroundWallet()
  const name = useCoinName()
  const q = useQuery({
    queryKey: ['traded', network],
    queryFn: ({ signal }) => server.traded(network, signal),
    ...{ staleTime: HOUR, refetchInterval: false, retry: 1 },
  })
  const one = (id: string): One => ({ id, code: codeOf(id), name: name(id), issuer: id.split(':')[1] })
  const ids = q.data?.map((x) => x.id) ?? []
  // Without the list, there are still the two that every wallet starts with.
  const known = [...new Set([...FIRST_COINS[network], ...ids.filter((id) => name(id))])].map(one)
  const rest = new Map<string, One[]>()
  // The one with the most money behind it stands for its name.
  for (const id of ids) if (!name(id)) rest.set(codeOf(id), [...(rest.get(codeOf(id)) ?? []), one(id)])
  return {
    known,
    rest: [...rest.values()],
    waits: q.isPending,
    failed: q.isError,
    again: q.refetch,
    asks: q.isFetching,
  }
}
