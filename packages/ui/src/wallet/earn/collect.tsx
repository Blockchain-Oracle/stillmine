/** The last look before the passkey, when the pool pays in a coin they never had. Leaving starts here too. */
import { t } from '@lingui/core/macro'
import { LEND, NETWORKS, RESERVE, TIME } from '@stillmine/core/config'
import type { Earn, Reason } from '@stillmine/core/flow'
import { findCoins } from '@stillmine/core/read/assets'
import { ltr } from '@stillmine/core/say'
import { Happened, type Prepared, WouldFail } from '@stillmine/core/wallet'
import { changeStopped } from '@stillmine/core/words'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { type CSSProperties, type ReactNode, useEffect, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useHome, useMaker, useNow, usePool, useSaved, useWallet } from '../bindings.tsx'
import { useWhileHere } from '../frame.tsx'
import { approving, unreached } from '../pay/explain.ts'
import { useWorth } from '../pay/payee.ts'
import { codeOf, exact } from '../pieces.tsx'
import { Foot, Line, Lines, Moving, many } from '../swap/deal.tsx'
import { Slide } from '../swap/slide.tsx'
import { useRewards } from './loan.ts'
import { fixEarn, trying, whyEarn } from './says.ts'
import { useSidesOf } from './sides.tsx'

interface Shared {
  onBusy: (busy: boolean) => void
  onBack: () => void
  /** It has a number now, and is followed from here on. */
  onSee: (id: string) => void
}
interface Chosen {
  what: Earn
  isNew: boolean
}

/** What the pool pays on top. There's nothing to type, so it starts here. */
export function Collect(at: Shared) {
  const { network } = useSaved()
  const { data: home } = useHome()
  const { data: pool } = usePool(true)
  const { online } = useAround()
  const { units, ids, isError } = useRewards()
  const [chosen, choose] = useState<Chosen>()
  const { reward } = LEND[network]
  if (!chosen && units && home)
    choose({
      what: {
        ...{ kind: 'earn', does: 'collect', coin: { id: reward, code: codeOf(reward) } },
        ...{ amount: `${units}`, ids },
      },
      isNew: !home.coins.some((c) => c.id === reward),
    })
  const none = !chosen && ((pool && !ids.length) || units === 0n || isError || !online)
  const { onBack } = at
  useEffect(() => {
    if (none) onBack()
  }, [none, onBack])
  return chosen ? <Checked {...at} {...chosen} /> : <div className="ck ck-waits" />
}

/** What trying it out said, and what happens on their yes. */
interface Tried {
  /** Exactly what they'd sign. For everything there is, only this knows how much comes out. */
  is?: Earn | undefined
  no?: Reason | undefined
  away: boolean
  retries: boolean
  again: () => void
  busy: boolean
  /** Their passkey is asking. After that, something else takes a moment. */
  asks: boolean
  problem?: string | undefined
  press?: (() => void) | undefined
}

/** Tried out on Stellar with their own coins first, so it's known that it works. */
function useTried({
  what,
  when,
  onBusy,
  onSee,
}: Pick<Shared, 'onBusy' | 'onSee'> & { what: Earn; when: boolean }): Tried {
  const { wallet } = useAroundWallet()
  const { network, owner } = useSaved()
  const { online } = useAround()
  const cache = useQueryClient()
  const here = useWhileHere()
  const now = useNow()
  const [problem, setProblem] = useState<string>()
  const [pressed, setPressed] = useState<Prepared>()
  const busy = !!pressed
  const q = useQuery({
    ...trying(wallet, { network, owner }, what),
    enabled: when,
    ...(busy && { refetchInterval: false, refetchOnWindowFocus: false, refetchOnReconnect: false }),
  })
  const ready = pressed ?? q.data
  /** An earlier try went through after all. That one is what they should see, not another one. */
  const over = q.error instanceof Happened ? q.error.id : undefined
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as soon as it's known
  useEffect(() => {
    if (over) onSee(over)
  }, [over])
  const no = !busy && q.error instanceof WouldFail ? q.error.reason : undefined
  const away = !busy && q.isError && !no && !over
  const old = now - q.dataUpdatedAt > 2 * TIME.prepared
  const press = async () => {
    const p = q.data
    if (!p) return
    const page = here()
    setPressed(p)
    setProblem(undefined)
    onBusy(true)
    try {
      const made = await wallet.pay(p, page)
      // Its number is used now. Kept, the next one like it would be taken for this one.
      cache.removeQueries({ queryKey: [network, owner, 'earn'] })
      if (!page.aborted) onSee(made)
    } catch (e) {
      if (page.aborted) return
      if (e instanceof Happened) return onSee(e.id)
      // The next look says why.
      if (!(e instanceof WouldFail)) setProblem(approving(e))
      setPressed(undefined)
      void q.refetch()
    } finally {
      onBusy(false)
    }
  }
  return {
    ...{ is: ready?.what.kind === 'earn' ? ready.what : undefined, no, away, busy, asks: true, problem },
    ...{ retries: q.isFetching, again: () => void q.refetch() },
    press: ready && !old && online && !away ? () => void press() : undefined,
  }
}

/** Into a coin this wallet has never held. The same yes adds it, so nothing can be tried out before that. */
function useAdded({
  what,
  when,
  onBusy,
  onSee,
}: Pick<Shared, 'onBusy' | 'onSee'> & { what: Earn; when: boolean }): Tried & { facts?: ReactNode } {
  const { wallet } = useAroundWallet()
  const { network, owner } = useSaved()
  const { change } = useWallet()
  const { online } = useAround()
  const cache = useQueryClient()
  const here = useWhileHere()
  const maker = useMaker()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  const { id } = what.coin
  const issuer = id.split(':')[1] ?? ''
  const coin = useQuery({
    queryKey: ['coins', network, id],
    queryFn: ({ signal }) => findCoins(NETWORKS[network], id, signal),
    enabled: when,
    ...{ staleTime: 5 * 60_000, retry: 1, meta: { passing: true } },
  })
  const facts = coin.data?.find((c) => c.id === id)
  const press = async () => {
    const page = here()
    setBusy(true)
    setProblem(undefined)
    onBusy(true)
    try {
      const made = await wallet.earnInto(what, page)
      cache.removeQueries({ queryKey: [network, owner, 'earn'] })
      if (made) {
        if (!page.aborted) onSee(made)
        return
      }
      const { stopped } = wallet.get().change ?? {}
      if (stopped) {
        const { title, text } = changeStopped(stopped)
        setProblem(`${title}. ${text}`)
      }
      await wallet.seen()
    } catch (e) {
      if (!page.aborted)
        setProblem(e instanceof WouldFail ? `${whyEarn(e.reason)}. ${fixEarn(e.reason) ?? ''}` : approving(e))
      // The coin is in by now, or nothing happened at all. Either way there's nothing left to watch.
      if (wallet.get().change) await wallet.seen().catch(() => undefined)
    } finally {
      setBusy(false)
      onBusy(false)
    }
  }
  const away = !busy && coin.isError && !facts
  const no: Reason | undefined = facts?.asks ? { code: 'not-accepted' } : undefined
  return {
    ...{ no, away, busy, asks: !change, problem },
    ...{ retries: coin.isFetching, again: () => void coin.refetch() },
    press: facts && online && !away && !no ? () => void press() : undefined,
    facts: (
      <>
        <Line name={t`${what.coin.code} is new here`}>
          {t`The same yes adds it`}
          <small title={issuer}>{t`Made by ${maker({ id, issuer })}`}</small>
        </Line>
        <Line name={t`Stellar’s deposit`}>{t`${ltr(`${exact(RESERVE.each)} XLM`)}, on us`}</Line>
      </>
    ),
  }
}

function Checked({ what, isNew, onBack, ...at }: Shared & Chosen) {
  const [, go] = useLocation()
  const { online } = useAround()
  const worth = useWorth()
  const ends = useSidesOf(what)
  const held = useTried({ ...at, what, when: !isNew })
  const added = useAdded({ ...at, what, when: isNew })
  const r: Tried = isNew ? added : held
  const { no } = r
  const amount = many((r.is ?? what).amount, what.coin.id)
  /** Nothing can be approved now, so all there is to say is why. */
  const stuck = !!no || (r.away && online)
  return (
    <div className="ck">
      <Moving of={ends} done={0} state="ready" />
      <p className="go-says">
        <b style={{ '--n': amount.length } as CSSProperties}>{amount}</b>
        <span>{worth(r.is ?? what)}</span>
      </p>
      {no && (
        <p className="ck-says" data-warns role="alert">
          {[`${whyEarn(no)}.`, t`Nothing was sent.`, fixEarn(no)].filter(Boolean).join(' ')}
        </p>
      )}
      {!stuck && (
        <Lines>
          {isNew && added.facts}
          <Line name={t`Fee`}>{t`None. We pay it.`}</Line>
        </Lines>
      )}
      <Foot wrong={r.away && online ? unreached() : r.problem}>
        {no ? (
          no.code === 'renew' ? (
            <Button onClick={() => go('/protection')}>{t`Renew it`}</Button>
          ) : (
            <Button onClick={onBack}>{t`Go back`}</Button>
          )
        ) : !online && !r.busy ? (
          <Button disabled>{t`You’re offline`}</Button>
        ) : r.away ? (
          <Button busy={r.retries} onClick={r.again}>{t`Try again`}</Button>
        ) : (
          <Slide
            says={
              !r.busy
                ? t`Slide to collect`
                : r.asks
                  ? t`Waiting for your passkey`
                  : t`Adding ${what.coin.code}. Keep this open`
            }
            busy={r.busy}
            asks={r.asks}
            off={!r.press}
            onYes={() => r.press?.()}
          />
        )}
      </Foot>
    </div>
  )
}
