/**
 * What a round's page knows, and from whom. Bets and money are read from Stellar itself; our server only says at once
 * what changed, and brings the price between two public ones.
 */
import { NETWORKS, ROUND, type RoundCoin } from '@stillmine/core/config'
import type { Candle, Step } from '@stillmine/core/market/facts'
import {
  endsAt,
  type Point,
  type Round,
  roundName,
  type Sides,
  type Went,
} from '@stillmine/core/rounds/check'
import { priceRoom, type Room, roundRoom } from '@stillmine/core/rounds/live'
import { potQuery } from '@stillmine/core/rounds/query'
import { type Pot, readPots } from '@stillmine/core/rounds/read'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useReducer } from 'react'
import { useAroundWallet, useSaved } from '../bindings.tsx'
import { useHistory } from '../history.ts'
import { useCandles } from '../market/asks.ts'
import { useWhen } from './clock.ts'
import { STICK, type Stick } from './drawing.ts'
import { useMine } from './mine.ts'
import { overOf, slipsOf } from './slips.ts'
import { thingOf } from './words.ts'

/** Without a word about the price for this long, in milliseconds, it has stopped. */
const STOPS = 15_000
/** Minutes a point of the line's past stands for, so that it reaches back to where each length begins. */
const LINES: Record<number, Step> = { 5: 1, 15: 1, 60: 1, 240: 5, 1440: 15 }
/** Candles that come in one answer, less a few. */
const REACH = 190

/** In a room of the live line for as long as this is on the page. */
function useRoom(room: Room) {
  const { wallet } = useAroundWallet()
  const [, said] = useReducer((n: number) => n + 1, 0)
  useEffect(() => wallet.rooms.enter(room, said), [wallet, room])
  return wallet.rooms
}

/** The live line of a price. It grows in place, so whoever draws it reads it again each time. */
export const useLine = (coin: RoundCoin) => useRoom(priceRoom(coin)).price(coin)

/** Since when there's been no price, in seconds. Nothing while it comes. */
export function useStopped(coin: RoundCoin): number | undefined {
  const line = useLine(coin)
  return useWhen(() =>
    line && Date.now() - line.heard > STOPS
      ? Math.round(line.points.at(-1)?.at ?? 0) || undefined
      : undefined,
  )
}

export interface RoundIs extends Sides {
  /** People who bet, without us, and the first few of them by their address. */
  many: number
  faces: readonly string[]
  /** The public prices it began and ended with. */
  from?: number | undefined
  to?: number | undefined
  went?: Went | undefined
  /** Stellar or our server has said something about it. */
  known: boolean
}
const NOBODY: readonly string[] = []
/** A round as it stands. A side only ever grows, so whoever has more of it knows better. */
export function useRound(r: Round): RoundIs {
  const { network } = useSaved()
  const said = useRoom(roundRoom(network, r)).round(network, r)
  const { data: pot } = useQuery(potQuery(network, r, !!said))
  return useMemo(() => {
    const most = (side: 'up' | 'down') => {
      const [a, b] = [BigInt(said?.[side] ?? 0), pot?.[side] ?? 0n]
      return a > b ? a : b
    }
    const [from, to] = [pot?.from ?? said?.from, pot?.to ?? said?.to]
    return {
      ...{ up: most('up'), down: most('down'), many: said?.many ?? 0, faces: said?.faces ?? NOBODY },
      ...{ from, to, went: pot?.went ?? said?.went, known: !!said || !!pot },
    }
  }, [said, pot])
}

/** All their tickets, the newest round first. `older`: there's more in their history. */
export function useSlips() {
  const { network, owner } = useSaved()
  const cache = useQueryClient()
  const { data: mine } = useMine()
  const { pages, older, is } = useHistory()
  const rows = pages?.rows ?? []
  const over = overOf(mine, rows)
  const names = over.map(roundName)
  const { data: pots, isPending } = useQuery({
    queryKey: [network, owner, 'over', names.join(' ')],
    queryFn: async ({ signal }) => {
      const nameOf = (name: string) => [network, 'round', name]
      const has = Object.fromEntries(
        names.flatMap((name) => {
          const pot = cache.getQueryData<Pot>(nameOf(name))
          return pot?.went ? [[name, pot]] : []
        }),
      ) as Record<string, Pot>
      const asks = over.filter((r) => !has[roundName(r)])
      const read = await readPots(NETWORKS[network], asks, signal)
      for (const [i, r] of asks.entries()) {
        const pot = read[i] as Pot
        has[roundName(r)] = pot
        // What's decided is kept on this device.
        if (pot.went) cache.setQueryData(nameOf(roundName(r)), pot)
      }
      return has
    },
    enabled: !!mine && over.length > 0,
    ...{ placeholderData: keepPreviousData, staleTime: Number.POSITIVE_INFINITY, refetchInterval: false },
    meta: { passing: true },
  })
  // biome-ignore lint/correctness/useExhaustiveDependencies: `rows` is a new list only when the pages are new ones
  const slips = useMemo(() => slipsOf(mine, rows, pots ?? {}), [mine, pages, pots])
  return {
    slips,
    unpaid: mine?.unpaid ?? 0n,
    /** Still looking, so "nothing yet" can't be said. */
    waits: !mine || !pages || (over.length > 0 && isPending),
    ...{ more: !!pages?.more, older, busy: is === 'busy' },
  }
}

/** Everybody in it, for the drawer and for a computer, where it's always open. */
export function useWho(r: Round, near: boolean) {
  const { server } = useAroundWallet()
  const { network } = useSaved()
  return useQuery({
    queryKey: [network, 'round', roundName(r), 'who'],
    queryFn: ({ signal }) => server.inRound(network, r, signal),
    ...{ enabled: near, staleTime: 2_000, refetchInterval: 10_000, meta: { passing: true } },
  })
}
/** How the last ones ended, the newest first. */
export function useEarlier(coin: RoundCoin, minutes: number, near = true) {
  const { server } = useAroundWallet()
  return useQuery({
    queryKey: ['earlier', coin, minutes],
    queryFn: ({ signal }) => server.earlierRounds(coin, minutes, signal),
    ...{ enabled: near, staleTime: 20_000, refetchInterval: 30_000, meta: { passing: true } },
  })
}
/** Every round that can be joined now, for pages that only show what there is. `minutes`: the length they show. */
export function useNext(minutes?: number) {
  const { server } = useAroundWallet()
  const { network } = useSaved()
  return useQuery({
    queryKey: [network, 'next-rounds', minutes ?? 0],
    queryFn: ({ signal }) => server.rounds(network, minutes, signal),
    ...{ staleTime: 5_000, refetchInterval: 15_000, meta: { passing: true } },
  })
}

const NONE: never[] = []
/**
 * What the price did before the live line begins, and its candles. A round from long ago brings its own. `moves`: by how
 * much that one's prices differ from the public ones it was decided with.
 */
export function usePast(
  r: Round,
  kind: 'line' | 'bars',
  { from, to }: { from?: number | undefined; to?: number | undefined },
) {
  const { server } = useAroundWallet()
  const step = (kind === 'bars' ? STICK[r.minutes] : LINES[r.minutes]) ?? 1
  const id = thingOf(r.coin)
  const long = step * 60
  const far = useWhen((now) => (now - r.start) / long > REACH)
  const now = useCandles(id, step, !far)
  const end = endsAt(r)
  const then = useQuery({
    queryKey: ['candles', id, step, 'until', end],
    queryFn: ({ signal }) => server.candles(id, step, end + long, signal),
    ...{ enabled: far, staleTime: Number.POSITIVE_INFINITY, refetchInterval: false, meta: { passing: true } },
  })
  const list = far ? then.data?.list : now.list
  return useMemo(() => {
    const all = list ?? (NONE as Candle[])
    const until = far ? end + long : Date.now() / 1_000
    const past: Point[] = all.flatMap(([at, , , , close]) =>
      at + long <= until ? [{ at: at + long, usd: close }] : [],
    )
    const bars: Stick[] = all.map(([at, open, high, low, close]) => [at, open, high, low, close])
    return { past, bars, moves: far ? movedBy(all, long, r, from, to) : undefined }
  }, [list, far, long, end, r, from, to])
}
/** The public price less the average of the candles it was made of. */
function movedBy(all: readonly Candle[], long: number, r: Round, from?: number, to?: number) {
  const by = [
    [r.start, from],
    [endsAt(r), to],
  ].flatMap(([at, usd]) => {
    if (at === undefined || usd === undefined) return []
    const its = all.filter(([t]) => t + long > at - ROUND.step && t < at)
    const each = its.map(([, o, h, l, c]) => (o + h + l + c) / 4)
    return each.length ? [usd - each.reduce((a, b) => a + b, 0) / each.length] : []
  })
  return by.length ? by.reduce((a, b) => a + b, 0) / by.length : 0
}
