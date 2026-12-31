/**
 * What Stellar would give for it at this moment, and the way to say yes to it. A coin they hold is tried out with their
 * own money first, so what's shown is exactly what's signed. For one they never held, or more than they have, it's the
 * exchange's own word.
 */
import { t } from '@lingui/core/macro'
import { NETWORKS, SWAP } from '@stillmine/core/config'
import { openLike, type Reason, type Swap } from '@stillmine/core/flow'
import { findCoins } from '@stillmine/core/read/assets'
import { atLeast, atMost, isFair } from '@stillmine/core/swap/check'
import { Happened, WouldFail } from '@stillmine/core/wallet'
import { changeStopped } from '@stillmine/core/words'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useOnline } from '../../data.tsx'
import { useAroundWallet, useNow, usePaused, useSaved, useWallet } from '../bindings.tsx'
import { useWhileHere } from '../frame.tsx'
import { approving } from '../pay/explain.ts'
import { codeOf } from '../pieces.tsx'
import { fixSwap, trying, useLost, useRoute, whySwap } from '../swap/says.ts'

/** Nothing is asked while they're still typing. */
const PAUSE = 250
/** Their own amount makes the price this much worse, so it's looked up how much there is at a good one. */
const DEEP = 0.04
const GOOD = 0.02
const PARTS = [50n, 25n, 10n, 5n, 2n, 1n]
/** Losing this part of their money, it isn't offered. */
const TOO_MUCH = 0.15

export interface Asked {
  give: string
  get: string
  /** One of these: what leaves, or what comes. */
  gives?: bigint | undefined
  gets?: bigint | undefined
  /** All there is of what leaves. */
  free: bigint
  /** The wallet has a place for what comes. */
  held: boolean
  /** More than they have, or there's nothing at all. A price can still be looked at. */
  only: boolean
  /** One is on its way already, so nothing is asked. */
  rests: boolean
  /** How far the price may still move, in hundredths of a percent. */
  moves?: number | undefined
}
export interface Answer {
  gives: bigint
  gets: bigint
  /** The least that comes or, when they said how much that is, the most that leaves. */
  limit: bigint
}

export function usePriceNow(a: Asked, onMade: (id: string) => void) {
  const { wallet, server } = useAroundWallet()
  const { network, owner } = useSaved()
  const { actions, change } = useWallet()
  const online = useOnline()
  const cache = useQueryClient()
  const here = useWhileHere()
  const now = useNow(5_000)
  const [problem, setProblem] = useState<string>()
  const [busy, setBusy] = useState<{ answer: Answer; adds: boolean }>()
  const exactly = a.gets !== undefined
  const moves = a.moves ?? SWAP.usual
  const units = a.gets ?? a.gives
  const key = `${a.give} ${a.get} ${exactly} ${units}`
  const still = usePaused(key, PAUSE) === key
  const on = online && still && !!units && !busy && !a.rests
  // One that stopped and could still happen. This one takes its number, so only one of them ever does.
  const of = openLike(actions, 'swap')?.id
  const [coin, into] = [a.give, a.get].map((id) => ({ id, code: codeOf(id) })) as [Swap['coin'], Swap['into']]
  const what: Swap = {
    ...{ kind: 'swap', coin, into, moves, route: '' },
    ...(exactly
      ? { amount: `${a.free}`, gets: `${units}`, least: `${units}`, costs: '0' }
      : { amount: `${units ?? 0}`, gets: '0', least: '0' }),
  }
  const tries = a.held && !a.only
  const q = useQuery({ ...trying(wallet, { network, owner }, what, of), enabled: on && tries })
  const r = useRoute(a.give, a.get, on && !tries ? units : undefined, exactly)
  const is = q.data?.what.kind === 'swap' ? q.data.what : undefined
  const said = r.data && (exactly ? r.data.gets : r.data.gives) === units ? r.data : undefined
  const found: Answer | undefined = tries
    ? is && {
        ...{ gives: BigInt(is.costs ?? is.amount), gets: BigInt(is.gets) },
        limit: BigInt(exactly ? is.amount : is.least),
      }
    : said && {
        ...said,
        limit: exactly ? least(atMost(said.gives, moves), a.free) : atLeast(said.gets, moves),
      }
  const answer = busy?.answer ?? (still ? found : undefined)
  const asks = tries ? q : r
  const at = asks.dataUpdatedAt

  // Stellar wants a coin's place made first. Its maker decides if anybody may.
  const maker = useQuery({
    queryKey: ['coins', network, a.get],
    queryFn: ({ signal }) => findCoins(NETWORKS[network], a.get, signal),
    enabled: !a.held && a.get !== 'native',
    ...{ staleTime: 5 * 60_000, retry: 1, meta: { passing: true } },
  })
  const facts = maker.data?.find((c) => c.id === a.get)
  const issuer = a.get.split(':')[1] ?? ''
  const who = useQuery({
    queryKey: ['known', issuer],
    queryFn: async () => (await server.known(issuer)) ?? null,
    enabled: network === 'mainnet' && !a.held && !!issuer,
    ...{ refetchInterval: false, retry: 1, retryDelay: 300, meta: { passing: true } },
  })

  const refused = q.error instanceof WouldFail && tries && on ? q.error.reason : undefined
  const no: Reason | undefined =
    refused ??
    (facts?.asks
      ? { code: 'not-accepted' }
      : !tries && on && r.data === null
        ? { code: 'no-route' }
        : undefined)
  const over = tries && q.error instanceof Happened ? q.error.id : undefined
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as soon as it's known
  useEffect(() => {
    if (over) onMade(over)
  }, [over])

  /* ---- What the price takes ---- */
  const lost = useLost(a.give, a.get, answer)
  const deep = useQuery({
    queryKey: [network, 'depth', a.give, a.get, `${answer?.gives}`],
    queryFn: async ({ signal }) => {
      const each = async (gives: bigint) => {
        const way = gives && (await wallet.route({ give: a.give, get: a.get, units: gives }, signal))
        return way ? Number(way.gets) / Number(gives) : 0
      }
      const parts = PARTS.map((p) => ((answer?.gives ?? 0n) * p) / 100n)
      const all = await Promise.all(parts.map(each))
      // A hundredth of it hardly moves the price, so that's what the others are held against.
      const best = all.at(-1) ?? 0
      return parts.find((_, k) => best > 0 && (all[k] ?? 0) > best * (1 - GOOD)) ?? 0n
    },
    enabled: online && !busy && !a.only && lost.own >= DEEP && !!answer,
    ...{ staleTime: 4 * SWAP.fresh, retry: 1, meta: { passing: true } },
  })

  // Between two answers it's about what the last one said, for the same two coins.
  const last = useRef<{ of: string; each: number }>(undefined)
  const pair = `${a.give} ${a.get}`
  if (answer?.gives) last.current = { of: pair, each: Number(answer.gets) / Number(answer.gives) }

  // From the moment its coin's place is being made until it's on its way, it's one wait.
  const began = useRef(false)
  began.current = !!busy?.adds && (began.current || !!change)

  const old = now - at > 2 * SWAP.fresh
  const away = !busy && ((asks.isError && !no && !over) || (!a.held && maker.isError && !facts))
  const ready = !!answer && online && !a.only && !old && !away && !no
  const may = ready && !lost.waits && lost.lost < TOO_MUCH && (tries || (!!facts && !who.isLoading))

  const press = async () => {
    if (!answer || !may) return
    const page = here()
    setBusy({ answer, adds: !tries })
    setProblem(undefined)
    try {
      const made = tries
        ? q.data && (await wallet.pay(q.data, page))
        : await wallet.swapInto(
            {
              ...what,
              gets: `${answer.gets}`,
              ...(exactly
                ? { amount: `${answer.limit}`, costs: `${answer.gives}` }
                : { least: `${answer.limit}` }),
            },
            page,
          )
      // Its number is used now. Kept, the next one like it would be taken for this one.
      cache.removeQueries({ queryKey: [network, owner, 'swap'] })
      if (page.aborted) return
      if (made) return onMade(made)
      const { stopped } = wallet.get().change ?? {}
      if (stopped) {
        const { title, text } = changeStopped(stopped)
        setProblem(`${title}. ${text}`)
      }
      await wallet.seen()
    } catch (e) {
      if (page.aborted) return
      if (e instanceof Happened) return onMade(e.id)
      setProblem(
        e instanceof WouldFail ? [`${whySwap(e.reason)}.`, fixSwap(e.reason)].join(' ') : approving(e),
      )
      // The coin has its place by now, or nothing happened at all. Either way there's nothing left to watch.
      if (!tries && wallet.get().change) await wallet.seen().catch(() => undefined)
      if (tries) void q.refetch()
    } finally {
      if (!page.aborted) setBusy(undefined)
    }
  }
  return {
    answer,
    /** What one unit brings, for saying about how much before the next answer. */
    each: last.current?.of === pair ? last.current.each : undefined,
    asking: online && !!units && !answer && !no && !away,
    none: no?.code === 'no-route',
    no,
    away,
    again: () => [void asks.refetch(), !a.held && void maker.refetch()],
    retries: asks.isFetching,
    lost,
    /** The market's price says something about this one. */
    fair: isFair(network, a.give, a.get),
    /** So much of what leaves still gets a good price. Missing: the price isn't the trouble. */
    good: lost.own >= DEEP && !a.only ? deep.data : undefined,
    tooMuch: lost.lost >= TOO_MUCH,
    may,
    press,
    problem,
    /** It's being approved, or their coin's place is being made. */
    busy: !!busy,
    adding: began.current,
    /** It's on its way in, and people said its maker cheats. */
    fraud: who.data?.stop === 'fraud' ? t`People have reported whoever made this coin for fraud.` : undefined,
    freezes: !a.held && !!facts?.freezes,
  }
}
export type PriceNow = ReturnType<typeof usePriceNow>
const least = (a: bigint, b: bigint) => (b > 0n && b < a ? b : a)
