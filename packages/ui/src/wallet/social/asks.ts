/** Everything Social asks for. What's the same for everybody is asked once, and whom they follow is never asked at all. */

import type { Thing } from '@stillmine/core/market'
import { thingOf } from '@stillmine/core/market'
import type { Trade } from '@stillmine/core/market/results'
import { inNetwork } from '@stillmine/core/prefs'
import type { AtPerson, BoardDays, Did, Lately, Place } from '@stillmine/core/social'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useMemo } from 'react'
import { useOnline } from '../../data.tsx'
import { useAroundWallet, useMarket, useNow, useSaved, useWallet } from '../bindings.tsx'
import { isLost } from '../undone.tsx'

const [SECOND, MINUTE] = [1_000, 60_000]
/** How often each is worth asking again. */
const EVERY = { live: 6 * SECOND, board: MINUTE, lately: 30 * SECOND, person: 30 * SECOND } as const
/** An answer this old isn't "now" anymore, so its clock stands still. */
const OLD = 45 * SECOND

/** People they don't want to see are gone from every list at once. */
export function useUnseen() {
  const { unseen } = useWallet().prefs
  return useMemo(() => new Set(unseen), [unseen])
}

/** What was bought and sold on Stellar's Mainnet in the last hour, and the time it is there, in seconds. */
export function useLive() {
  const { server } = useAroundWallet()
  const online = useOnline()
  const unseen = useUnseen()
  const q = useQuery({
    queryKey: ['social', 'live'],
    queryFn: ({ signal }) => server.people.live(signal),
    ...{ staleTime: EVERY.live / 2, refetchInterval: EVERY.live },
  })
  const now = useNow(5 * SECOND)
  const { data, dataUpdatedAt } = q
  const since = now - dataUpdatedAt
  const late = !online || since > OLD
  // Back after a while: the new answer is on its way, and that isn't a lost connection.
  const renews = online && late && q.isFetching && !q.failureCount
  const at = data ? data.at + (late ? 0 : Math.max(0, since) / SECOND) : now / SECOND
  const list = useMemo(() => data?.list.filter((s) => !unseen.has(s.who)), [data, unseen])
  return {
    ...{ list, at, late, renews, failed: isLost(q, online), busy: q.isFetching },
    again: () => void q.refetch(),
  }
}
/** Somebody's last swaps from the public record. */
export function useStranger(address: string, wanted = true) {
  const { server } = useAroundWallet()
  return useQuery({
    queryKey: ['social', 'stranger', address],
    queryFn: ({ signal }) => server.people.stranger(address, signal),
    ...{ enabled: wanted, staleTime: EVERY.person, refetchInterval: MINUTE, meta: { passing: true } },
  })
}
export function useBoard(days: BoardDays) {
  const { server } = useAroundWallet()
  const { network } = useSaved()
  const unseen = useUnseen()
  const q = useQuery({
    queryKey: ['social', network, 'board', days],
    queryFn: ({ signal }) => server.people.board(network, days, signal),
    ...{ staleTime: EVERY.board / 2, refetchInterval: EVERY.board },
  })
  const places = useMemo(
    (): Place[] | undefined => q.data?.places.filter((p) => !unseen.has(p.address)),
    [q.data, unseen],
  )
  return { ...q, places }
}
/** What everybody with a page did this week. */
export function useLately() {
  const { server } = useAroundWallet()
  const { network } = useSaved()
  const unseen = useUnseen()
  const q = useQuery({
    queryKey: ['social', network, 'lately'],
    queryFn: ({ signal }) => server.people.lately(network, signal),
    ...{ staleTime: EVERY.lately / 2, refetchInterval: EVERY.lately },
  })
  const list = useMemo(
    (): Did[] | undefined => q.data?.filter((d) => !unseen.has(d.address)),
    [q.data, unseen],
  )
  return { ...q, list }
}
export function usePerson(address: string, wanted = true) {
  const { server } = useAroundWallet()
  const { network } = useSaved()
  return useQuery({
    queryKey: ['social', network, 'person', address],
    queryFn: ({ signal }): Promise<AtPerson> => server.people.at(network, address, signal),
    ...{ enabled: wanted, staleTime: EVERY.person / 2, refetchInterval: EVERY.person },
  })
}
/** Their own, whether anybody else can see it or not. */
export function useOwn(wanted = true) {
  const { server } = useAroundWallet()
  const { network, owner, guard } = useSaved()
  return useQuery({
    queryKey: ['social', network, 'own', owner],
    queryFn: ({ signal }) => server.people.own(network, { owner, guard }, signal),
    ...{ enabled: wanted && !!guard, staleTime: EVERY.person / 2, refetchInterval: EVERY.person },
  })
}

/** Whom they follow on this network, the newest first. */
export function useFollows() {
  const { wallet } = useAroundWallet()
  const client = useQueryClient()
  const { prefs } = useWallet()
  const { network } = useSaved()
  const all = useMemo(
    () =>
      (prefs.follows ?? [])
        .flatMap((x) => (x.startsWith(inNetwork(network, '')) ? [x.slice(network.length + 1)] : []))
        .reverse(),
    [prefs.follows, network],
  )
  const press = (who: string) =>
    void wallet
      .follow(who)
      .then(() => client.invalidateQueries({ queryKey: ['social', network, 'person', who] }))
  return { all, has: (who: string) => all.includes(who), press }
}

export type Its = Pick<Thing, 'id' | 'code' | 'on' | 'name' | 'kind' | 'tint'> & { usd?: number }
/** A coin nobody knows has no colour of its own. */
const GREY = '#85837c'
/** What a coin is called and what it costs, from the one list. One that isn't there is known by its letters. */
export function useThing(): (coin: string) => Its {
  const { data } = useMarket()
  return useCallback(
    (id: string): Its => {
      const it = thingOf(data?.things ?? [], id)
      if (it) return it
      const code = id === 'native' ? 'XLM' : (id.split(':')[0] ?? id)
      return { id, code, on: id, name: code, kind: 'coin', tint: GREY }
    },
    [data],
  )
}

/** When something happened, for a list of trades: when it was closed, or opened. */
export const whenOf = (t: Trade) => t.closed ?? t.opened
export const whichSwap = (list: readonly Lately[] | undefined, id: string) => list?.find((s) => s.id === id)
