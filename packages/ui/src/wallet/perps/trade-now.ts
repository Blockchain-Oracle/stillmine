/**
 * A change to a trade as it stands at this moment, tried out on Stellar with their own money, and the way to say yes to
 * it: opening, putting more in, closing, and the prices it closes at by itself. Only one of them is ever on its way.
 */
import { SWAP } from '@stillmine/core/config'
import { openLike, type Reason, type Trade } from '@stillmine/core/flow'
import { Happened, WouldFail } from '@stillmine/core/wallet'
import { changeStopped } from '@stillmine/core/words'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useAround } from '../../data.tsx'
import { useAroundWallet, useNow, usePaused, useSaved, useWallet } from '../bindings.tsx'
import { useWhileHere } from '../frame.tsx'
import { approving } from '../pay/explain.ts'
import { FRESH, fixSwap, whySwap } from '../swap/says.ts'

/** Nothing is asked while they're still typing. */
const PAUSE = 250

export interface Asked {
  /** What tells this one from any other. The price isn't part of it: it moves, and nobody asks again for that. */
  key: string
  /** The change itself, at the price there is when it's asked. Nothing: there's nothing to ask yet. */
  what: (price: bigint) => Trade | undefined
  price: bigint | undefined
  /** The wallet has a place for the dollars of this market. */
  held: boolean
  /** They can only look at it. */
  only?: boolean
  /** One is on its way already, so nothing is asked. */
  rests?: boolean
  /** Paid with another coin before there's a place for the dollars: about what it takes. */
  about?: bigint
}

export function useTradeNow(a: Asked, onMade: (id: string) => void) {
  const { wallet } = useAroundWallet()
  const { network, owner } = useSaved()
  const { actions, change } = useWallet()
  const { online } = useAround()
  const cache = useQueryClient()
  const here = useWhileHere()
  const now = useNow(5_000)
  const [problem, setProblem] = useState<{ of: string; says: string }>()
  const [busy, setBusy] = useState<{ adds: boolean }>()
  const still = usePaused(a.key, PAUSE) === a.key
  // One that stopped and could still happen. This one takes its number, so only one of them ever does.
  const of = openLike(actions, 'trade')?.id
  const newest = useRef(a)
  newest.current = a
  const built = () => {
    const { what, price } = newest.current
    const is = price && what(price)
    if (!is) throw new Error('There’s nothing to ask')
    return is
  }
  const ready = !!a.price && !!a.what(a.price) && !a.only
  const tries = a.held && !a.only
  const q = useQuery({
    queryKey: [network, owner, 'trade', a.key, of ?? ''],
    queryFn: () => wallet.prepare(built(), of),
    enabled: online && still && ready && !busy && !a.rests && tries,
    ...FRESH,
    // Its number belongs to it, so two answers are never mixed.
    structuralSharing: false,
    retry: (n: number, e: Error) => n < 1 && !(e instanceof WouldFail || e instanceof Happened),
  })
  const refused = q.error instanceof WouldFail && tries ? q.error.reason : undefined
  const no: Reason | undefined = still && !busy && ready ? refused : undefined
  const over = tries && q.error instanceof Happened ? q.error.id : undefined
  const made = useRef(onMade)
  made.current = onMade
  useEffect(() => {
    if (over) made.current(over)
  }, [over])

  const old = now - q.dataUpdatedAt > 2 * SWAP.fresh
  const away = !busy && ready && tries && q.isError && !no && !over
  const may = online && ready && still && !a.rests && (tries ? !!q.data && !q.isError && !old : true)

  // From the moment the dollars' place is being made until it's on its way, it's one wait.
  const began = useRef(false)
  began.current = !!busy?.adds && (began.current || !!change)

  const press = async () => {
    if (!may || busy) return
    const page = here()
    // What it was slid for. Once it's on its way their money counts as gone, and the form reads another sum.
    const tell = made.current
    const says = (is: string) => setProblem({ of: a.key, says: is })
    setBusy({ adds: !tries })
    setProblem(undefined)
    try {
      const is = built()
      const id = tries
        ? q.data && (await wallet.pay(q.data, page))
        : await wallet.tradeInto(is.way && a.about ? { ...is, amount: `${a.about}` } : is, page)
      // Its number is used now. Kept, the next one like it would be taken for this one.
      cache.removeQueries({ queryKey: [network, owner, 'trade'] })
      if (page.aborted) return
      if (id) return tell(id)
      const { stopped } = wallet.get().change ?? {}
      if (stopped) {
        const { title, text } = changeStopped(stopped)
        says(`${title}. ${text}`)
      }
      await wallet.seen()
    } catch (e) {
      if (page.aborted) return
      if (e instanceof Happened) return tell(e.id)
      says(e instanceof WouldFail ? [`${whySwap(e.reason)}.`, fixSwap(e.reason)].join(' ') : approving(e))
      // The dollars have their place by now, or nothing happened at all.
      if (!tries && wallet.get().change) await wallet.seen().catch(() => undefined)
      if (tries) void q.refetch()
    } finally {
      if (!page.aborted) setBusy(undefined)
    }
  }
  const answer = still && q.data?.what.kind === 'trade' ? q.data.what : undefined
  return {
    /** What Stellar said it comes to, once it has. */
    ...{ answer, no, away, may, press },
    problem: problem?.of === a.key ? problem.says : undefined,
    again: () => void q.refetch(),
    retries: q.isFetching,
    /** Their passkey is asking, or the dollars' place is being made. */
    busy: !!busy,
    adding: began.current,
  }
}
export type TradeNow = ReturnType<typeof useTradeNow>
