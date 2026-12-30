/**
 * A bet as it stands at this moment, tried out on Stellar with their own money, and the way to say yes to it. Paid with
 * another coin, the exchange makes just the dollars it puts in.
 */
import { SWAP } from '@stillmine/core/config'
import { type Bet, openLike, type Reason } from '@stillmine/core/flow'
import { type Round, roundName, type Side } from '@stillmine/core/rounds/check'
import { Happened, WouldFail } from '@stillmine/core/wallet'
import { changeStopped } from '@stillmine/core/words'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useAround } from '../../data.tsx'
import { useAroundWallet, useNow, usePaused, useSaved, useWallet } from '../bindings.tsx'
import { useWhileHere } from '../frame.tsx'
import { approving } from '../pay/explain.ts'
import { codeOf } from '../pieces.tsx'
import { FRESH, fixSwap, whySwap } from '../swap/says.ts'

/** Nothing is asked while they're still typing. */
const PAUSE = 250

export interface Asked {
  round: Round
  side: Side
  /** What they pay with. */
  coin: string
  /** It's in dollars itself. */
  dollars: boolean
  /** What goes on that side, in dollars. */
  puts: bigint
  /** All there is of what they pay with, and about what it takes. */
  free: bigint
  about: bigint
  /** The wallet has a place for dollars. */
  held: boolean
  /** They can only look at it: they have less than that, or nothing at all. */
  only: boolean
  /** One is on its way already, so nothing is asked. */
  rests: boolean
}

export function useBetNow(a: Asked, on: { made: (id: string) => void; late: () => void }) {
  const { wallet } = useAroundWallet()
  const { network, owner } = useSaved()
  const { actions, change } = useWallet()
  const { online } = useAround()
  const cache = useQueryClient()
  const here = useWhileHere()
  const now = useNow(5_000)
  const [problem, setProblem] = useState<string>()
  const [busy, setBusy] = useState<{ adds: boolean }>()
  const key = `${roundName(a.round)} ${a.side} ${a.coin} ${a.puts}`
  const still = usePaused(key, PAUSE) === key
  // One that stopped and could still happen. This one takes its number, so only one of them ever does.
  const of = openLike(actions, 'bet')?.id
  const what: Bet = {
    ...{ kind: 'bet', coin: { id: a.coin, code: codeOf(a.coin) }, round: a.round, side: a.side },
    ...{ amount: `${a.dollars ? a.puts : a.free}`, puts: `${a.puts}` },
    ...(!a.dollars && { way: { route: '', costs: '0', moves: SWAP.usual } }),
  }
  const tries = a.held && !a.only
  const q = useQuery({
    queryKey: [network, owner, 'bet', key, of ?? ''],
    queryFn: () => wallet.prepare(what, of),
    enabled: online && still && a.puts > 0n && !busy && !a.rests && tries,
    ...FRESH,
    // Its number belongs to it, so two answers are never mixed.
    structuralSharing: false,
    retry: (n: number, e: Error) => n < 1 && !(e instanceof WouldFail || e instanceof Happened),
  })
  const refused = q.error instanceof WouldFail && tries ? q.error.reason : undefined
  const no: Reason | undefined = still && !busy ? refused : undefined
  const over = tries && q.error instanceof Happened ? q.error.id : undefined
  const says = useRef(on)
  says.current = on
  useEffect(() => {
    if (over) says.current.made(over)
  }, [over])

  const old = now - q.dataUpdatedAt > 2 * SWAP.fresh
  const away = !busy && tries && q.isError && !no && !over
  const may = online && !a.only && a.puts > 0n && still && (tries ? !!q.data && !q.isError && !old : true)

  // From the moment the dollars' place is being made until it's on its way, it's one wait.
  const began = useRef(false)
  began.current = !!busy?.adds && (began.current || !!change)

  const press = async () => {
    if (!may) return
    const page = here()
    setBusy({ adds: !tries })
    setProblem(undefined)
    try {
      const made = tries
        ? q.data && (await wallet.pay(q.data, page))
        : await wallet.betInto({ ...what, amount: `${a.about}` }, page)
      // Its number is used now. Kept, the next one like it would be taken for this one.
      cache.removeQueries({ queryKey: [network, owner, 'bet'] })
      if (page.aborted) return
      if (made) return on.made(made)
      const { stopped } = wallet.get().change ?? {}
      if (stopped) {
        const { title, text } = changeStopped(stopped)
        setProblem(`${title}. ${text}`)
      }
      await wallet.seen()
    } catch (e) {
      if (page.aborted) return
      if (e instanceof Happened) return on.made(e.id)
      if (e instanceof WouldFail && e.reason.code === 'round-closed') on.late()
      else
        setProblem(
          e instanceof WouldFail ? [`${whySwap(e.reason)}.`, fixSwap(e.reason)].join(' ') : approving(e),
        )
      // The dollars have their place by now, or nothing happened at all.
      if (!tries && wallet.get().change) await wallet.seen().catch(() => undefined)
      if (tries) void q.refetch()
    } finally {
      if (!page.aborted) setBusy(undefined)
    }
  }
  return {
    /** What it costs in the coin they pay with, once Stellar has said so. */
    costs: q.data?.what.kind === 'bet' && still ? q.data.what.way?.costs : undefined,
    ...{ no, away, may, press, problem },
    again: () => void q.refetch(),
    retries: q.isFetching,
    /** Their passkey is asking, or the dollars' place is being made. */
    busy: !!busy,
    adding: began.current,
  }
}
export type BetNow = ReturnType<typeof useBetNow>
