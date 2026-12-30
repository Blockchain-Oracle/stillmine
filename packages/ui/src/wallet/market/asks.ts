/** What a coin's page asks our server. It's the same for everybody, and says nothing about whoever asks. */
import { type Candle, LIVE, type Step } from '@stillmine/core/market/facts'
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useMemo } from 'react'
import { useAroundWallet } from '../bindings.tsx'

const [SECOND, MINUTE] = [1_000, 60_000]
/** A step that still moves is asked for again this often, and one that's a picture of the past this seldom. */
const again = (step: Step) => (LIVE.includes(step) ? 20 * SECOND : 5 * MINUTE)

/** The newest candles of a length, and older ones once somebody went back that far. */
export function useCandles(id: string, step: Step, wanted = true) {
  const { server } = useAroundWallet()
  const of = useCallback(
    (step: Step) => ({
      queryKey: ['candles', id, step],
      queryFn: ({ signal }: { signal: AbortSignal }) => server.candles(id, step, undefined, signal),
      staleTime: again(step),
    }),
    [server, id],
  )
  const now = useQuery({ ...of(step), enabled: wanted, refetchInterval: again(step) })
  const from = now.data?.more && now.data.list[0]?.[0]
  const past = useInfiniteQuery({
    queryKey: ['candles', id, step, 'past'],
    queryFn: ({ pageParam, signal }) => server.candles(id, step, pageParam, signal),
    initialPageParam: from || 0,
    getNextPageParam: (page) => (page.more ? page.list[0]?.[0] : undefined),
    ...{ enabled: false, staleTime: Number.POSITIVE_INFINITY },
  })
  const list = useMemo(() => {
    if (!now.data) return undefined
    const before = (past.data?.pages ?? []).flatMap((p) => p.list).sort((a, b) => a[0] - b[0])
    const [first] = now.data.list
    const all: Candle[] = []
    for (const c of before) if (first && c[0] < first[0] && c[0] !== all.at(-1)?.[0]) all.push(c)
    return [...all, ...now.data.list]
  }, [now.data, past.data])
  const keep = useQueryClient()
  return {
    list,
    failed: now.isError && !now.data,
    busy: now.isFetching,
    again: () => void now.refetch(),
    /** They're near the oldest one. */
    older: () => {
      if (from && !past.isFetching && (!past.data || past.hasNextPage)) void past.fetchNextPage()
    },
    /** So the next press has its answer already. */
    before: useCallback(
      (steps: readonly Step[]) => {
        for (const s of steps) void keep.prefetchQuery(of(s))
      },
      [keep, of],
    ),
  }
}

export function useFacts(id: string, wanted = true) {
  const { server } = useAroundWallet()
  return useQuery({
    enabled: wanted,
    ...{ queryKey: ['coin-facts', id], queryFn: ({ signal }) => server.coinFacts(id, signal) },
    ...{ staleTime: 5 * MINUTE, refetchInterval: 5 * MINUTE },
  })
}
/** Only while somebody looks at them. */
export function useTrades(id: string) {
  const { server } = useAroundWallet()
  return useQuery({
    ...{ queryKey: ['coin-trades', id], queryFn: ({ signal }) => server.coinTrades(id, signal) },
    ...{ staleTime: 20 * SECOND, refetchInterval: 30 * SECOND },
  })
}
