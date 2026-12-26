/** Dollars to somebody on another network: how much, and the last look before the passkey. */

import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { isSame, likeOther } from '@stillmine/core/across/address'
import { whole } from '@stillmine/core/across/circle'
import { OTHERS, type OtherId, TIME, USDC } from '@stillmine/core/config'
import { ACROSS } from '@stillmine/core/config/others'
import { type Action, type Out, openLike } from '@stillmine/core/flow'
import { fromUnits } from '@stillmine/core/money'
import { holdings } from '@stillmine/core/read/holdings'
import { ltr } from '@stillmine/core/say'
import { checkAmount, parseAmount } from '@stillmine/core/send/check'
import { Happened, type Prepared, type Wallet, WouldFail } from '@stillmine/core/wallet'
import { ago, fixOf, sendProblem, whyOf } from '@stillmine/core/words'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useEffect, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { AlertCircle, FaceId } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useHome, useNow, usePaused, useSaved, useWallet } from '../bindings.tsx'
import { type Draft, useDraft, writeDraft } from '../draft.ts'
import { Coins } from '../drawn.tsx'
import { useAlsoLent } from '../earn/loan.ts'
import { Title, useOpen, useWhileHere } from '../frame.tsx'
import { approving, unreached } from '../pay/explain.ts'
import { From } from '../pay/from.tsx'
import { useTowards, useWorth } from '../pay/payee.ts'
import { Keys, TypedCoins, useAmount, useKeys } from '../pay/typed.tsx'
import { exact, Fact, Facts, Soon, Waiting, Wrong } from '../pieces.tsx'
import { Own, useStands } from '../protection/own.tsx'
import { Scene } from '../scene.tsx'
import { DollarAt } from './marks.tsx'
import { paidThere } from './places.tsx'
import { dollars, feeQuery, inAbout, nearly, whoQuery } from './says.ts'

/** The payment as it's written so far, and what's still wrong with it. */
function useOut(d: Draft & { there: OtherId }) {
  const { network } = useSaved()
  const { actions } = useWallet()
  const { data: home } = useHome()
  const who = useQuery({ ...whoQuery(network, d.there, d.to), enabled: d.there === 'solana' })
  const costs = useQuery(feeQuery(network, d.there, who.data))
  const fee = costs.data
  const asked = costs.isEnabled ? costs : who
  const list = home ? holdings(home, actions) : []
  const coin = list.find((h) => h.id === USDC[network])
  // The seventh place would stay behind.
  const units = whole(parseAmount(d.amount) ?? 0n)
  const problem = coin && checkAmount({ amount: d.amount, coin })
  const eaten = !!units && fee !== undefined && units <= fee
  const paid = paidThere(home?.history?.rows ?? [])
  const known = likeOther(
    d.to,
    paid.map((p) => p.to),
  )
  const what: Out | undefined =
    coin && units && !problem && !eaten
      ? {
          ...{ kind: 'out', coin: { id: coin.id, code: coin.code }, amount: `${units}` },
          // It comes with the dry run.
          ...{ fee: '0', there: d.there, to: d.to },
        }
      : undefined
  return {
    ...{ home, coin, units, problem, eaten, fee, asked, what, paid },
    /** They were asked on the first page whether it's really this one, and haven't answered. */
    alike: !!known && !d.said.other,
    /** One that stopped and could still happen. The next one takes its number, so only one of them ever does. */
    of: openLike(actions, 'out')?.id,
  }
}

/** Tried out on Stellar with their own dollars. What comes back is exactly what they'd sign. */
const trying = (
  wallet: Wallet,
  { network, owner }: { network: string; owner: string },
  w: Out,
  of?: string,
) => ({
  queryKey: [network, owner, 'out', w.there, w.to, w.amount, of ?? ''],
  queryFn: () => wallet.prepare(w, of),
  ...{ staleTime: ACROSS.fresh, refetchInterval: ACROSS.fresh, gcTime: 60_000, retryDelay: 300 },
  ...{ meta: { passing: true }, structuralSharing: false },
  retry: (n: number, e: Error) => n < 1 && !(e instanceof WouldFail || e instanceof Happened),
})

export function OutAmountPage({ d }: { d: Draft & { there: OtherId } }) {
  const { wallet } = useAroundWallet()
  const { id, network, owner } = useSaved()
  const { online } = useAround()
  const cache = useQueryClient()
  const [, go] = useLocation()
  const open = useOpen()
  const state = useStands()
  const above = useTowards(d)
  const worth = useWorth()
  const keys = useKeys()
  const typed = useAmount(d.amount, (amount) => writeDraft(id, { amount }))
  const { home, coin, units, problem, eaten, fee, asked, what, of, alike } = useOut(d)
  const lent = useAlsoLent(USDC[network])
  const place = OTHERS[d.there].name
  useEffect(() => {
    if (alike) go('/send', { replace: true })
  }, [alike, go])

  // Tried out while they're still looking at the number, so the next page opens ready.
  const paused = usePaused(what && online ? what.amount : '', 400)
  // biome-ignore lint/correctness/useExhaustiveDependencies: the amount is all that changes here
  useEffect(() => {
    if (what && paused === what.amount) void cache.prefetchQuery(trying(wallet, { network, owner }, what, of))
  }, [paused])

  const says = problem ? sendProblem(problem, 'USDC') : undefined
  const wrong = !coin
    ? home && t`Only USDC can go there, and you have none.`
    : eaten && fee !== undefined
      ? t`It costs ${dollars(fee)}. Send more.`
      : (((problem === 'too-much' && lent) || says?.text) ??
        (asked.isError && online ? t`Couldn’t read what it costs.` : undefined))
  const next = (e: FormEvent) => {
    e.preventDefault()
    if (what && online) go('/send/check')
  }
  return (
    <Scene
      {...{ state, above }}
      step="amount"
      held={<TypedCoins of={typed} keys={keys} code="USDC" wrong={says?.field === 'amount' || eaten} />}
      chip={
        wrong && (
          <span className="sc-chip sc-wrong" role="alert">
            <AlertCircle size={18} />
            <span>{wrong}</span>
          </span>
        )
      }
      says={
        units && coin
          ? worth({ kind: 'out', coin, amount: `${units}`, fee: '0', there: d.there, to: d.to })
          : ''
      }
      onBack={() => go('/send')}
    >
      <form onSubmit={next} className="contents">
        <Title className="sr-only">{t`How much?`}</Title>
        {coin ? (
          <div className="sc-swaps">
            <From coin={coin} says={t`${ltr(`${exact(coin.free)} ${coin.code}`)} to spend`}>
              <button
                type="button"
                className="wl-pill"
                disabled={coin.free === 0n}
                onClick={() => {
                  const value = fromUnits(whole(coin.free))
                  typed.take({ value, at: value.length })
                }}
              >
                <Trans>Max</Trans>
              </button>
            </From>
            <div className="sc-turn" />
            <From
              coin={{ id: d.there, code: 'USDC', name: t`They get` }}
              mark={<DollarAt id={d.there} />}
              label={t`Change network`}
              says={t`On ${place}`}
              onPick={() => go('/send')}
            >
              {fee !== undefined && units > fee && problem !== 'too-much' ? (
                <b className="sc-gets">{nearly(units - fee)}</b>
              ) : (
                units > 0n &&
                asked.isFetching && (
                  <span
                    className="ghost"
                    role="status"
                    aria-label={t`Checking`}
                    style={{ width: 96, height: 20 }}
                  />
                )
              )}
            </From>
          </div>
        ) : (
          !home && <Waiting label={t`Loading your coins`} of={[124, 88]} />
        )}
        <div className="sc-foot">
          {keys && !!coin && <Keys of={typed} />}
          {!online ? (
            <Button disabled>{t`You’re offline`}</Button>
          ) : home && (!coin || coin.units === 0n) ? (
            <Button onClick={() => open('/swap')}>{t`Swap to ${'USDC'}`}</Button>
          ) : asked.isError ? (
            <Button busy={asked.isFetching} onClick={() => void asked.refetch()}>{t`Try again`}</Button>
          ) : (
            <Button type="submit" disabled={!what || fee === undefined}>
              {says?.button ?? t`Continue`}
            </Button>
          )}
        </div>
      </form>
    </Scene>
  )
}

export function OutCheckPage({ d }: { d: Draft & { there: OtherId } }) {
  const [, go] = useLocation()
  const { home, what: now, of, alike, paid } = useOut(d)
  // What they chose on the page before. Money that comes or goes while they read doesn't change it.
  const [chosen, choose] = useState(alike ? undefined : now)
  if (!chosen && now && !alike) choose(now)
  const lost = alike ? '/send' : !chosen && home ? '/send/amount' : undefined
  useEffect(() => {
    if (lost) go(lost, { replace: true })
  }, [lost, go])
  if (!chosen)
    return (
      <Own step="opening" onBack={() => go('/send/amount')}>
        {null}
      </Own>
    )
  return (
    <Checked
      {...{ of, d }}
      what={chosen}
      known={!home?.history || paid.some((p) => isSame(p.to, chosen.to))}
    />
  )
}

/** The same dollars to the same address, a moment ago. */
const lately = (all: readonly Action[], w: Out, now: number) =>
  all.find(
    ({ what, state, at }) =>
      what.kind === 'out' &&
      state !== 'failed' &&
      now - at < TIME.same &&
      isSame(what.to, w.to) &&
      what.there === w.there &&
      what.amount === w.amount,
  )

function Checked({ what, of, d, known }: { what: Out; of?: string; d: Draft; known: boolean }) {
  const { wallet } = useAroundWallet()
  const { actions } = useWallet()
  const { id, network, owner } = useSaved()
  const { online } = useAround()
  const cache = useQueryClient()
  const [, go] = useLocation()
  const state = useStands()
  const here = useWhileHere()
  const now = useNow()
  // The draft is empty the moment it's approved, and this page is still in sight then.
  const towards = useTowards(d)
  const [above] = useState(towards)
  const worth = useWorth()
  const [problem, setProblem] = useState<string>()
  /** From the press on, it stays as they read it. */
  const [pressed, setPressed] = useState<{ p: Prepared; same?: Action }>()
  const busy = !!pressed
  const q = useQuery({
    ...trying(wallet, { network, owner }, what, of),
    ...(busy && { refetchInterval: false, refetchOnWindowFocus: false, refetchOnReconnect: false }),
  })
  const who = useQuery(whoQuery(network, what.there, what.to)).data?.is
  const ready = pressed?.p ?? q.data
  const is = ready?.what.kind === 'out' ? ready.what : undefined
  const no = !busy && q.error instanceof WouldFail ? q.error.reason : undefined
  const away = !busy && q.isError && !no && !(q.error instanceof Happened)
  /** They were in another tab. What it costs now comes first. */
  const old = now - q.dataUpdatedAt > 2 * ACROSS.fresh
  const mayPress = !!ready && !old && online && !away
  const same = pressed ? pressed.same : lately(actions, what, now)
  const place = OTHERS[what.there].name
  const back = () => go('/send/amount')
  const over = q.error instanceof Happened ? q.error.id : undefined
  const see = (one: string) => {
    go(`/payment/${one}`, { replace: true })
    writeDraft(id)
  }
  // An earlier try went through after all. That one is what they should see, not another payment.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as soon as it's known
  useEffect(() => {
    if (over) see(over)
  }, [over])

  const pay = async () => {
    const p = q.data
    if (!p) return
    const page = here()
    setPressed({ p, ...(same && { same }) })
    setProblem(undefined)
    try {
      const made = await wallet.pay(p, page)
      // Its number is used now. Kept, the next one like it would be taken for this one.
      cache.removeQueries({ queryKey: [network, owner, 'out'] })
      if (page.aborted) return
      see(made)
    } catch (e) {
      if (page.aborted) return
      if (e instanceof Happened) return see(e.id)
      setProblem(approving(e))
      setPressed(undefined)
      void q.refetch()
    }
  }
  /** What they should know first is the page's own heading. */
  const [title, say] = no
    ? [whyOf(no), [t`Nothing was sent.`, fixOf(no)].filter(Boolean).join(' ')]
    : same
      ? [t`Pay again?`, t`You paid the same amount here ${ago(same.at, now)}.`]
      : [
          t`Check and pay`,
          who === 'app'
            ? t`This is an app on ${place}, not a person. Only pay it if it asked you to.`
            : who === 'new'
              ? t`Nobody has used this address yet, so check it’s right.`
              : known
                ? undefined
                : t`First time here? Try a small amount first.`,
        ]
  const soon = away || !online ? '—' : <Soon label={t`Checking`} />
  return (
    <Scene
      {...{ above, state }}
      held={<Coins amount={exact(what.amount)} code="USDC" />}
      says={worth(what)}
      step={no ? 'no' : 'check'}
      // While their passkey is asking, there's one thing to answer.
      onBack={() => !busy && back()}
    >
      <Title className="sc-title">{title}</Title>
      {say && (
        <p className="sc-say" role={no ? 'alert' : undefined}>
          {say}
        </p>
      )}
      <Facts>
        <Fact name={t`Address`} whole={what.to}>
          {t`On ${place}`}
        </Fact>
        {!no && (
          <>
            <Fact name={t`They get`}>
              {is ? dollars(BigInt(is.amount) - BigInt(is.fee)) : soon}
              <small>{inAbout(true)}</small>
            </Fact>
            <Fact name={t`Fee`}>
              {is ? dollars(is.fee) : soon}
              <small>{t`Circle takes it for ${place}’s own fee`}</small>
            </Fact>
          </>
        )}
      </Facts>
      <div className="sc-foot">
        <Wrong>{away && online ? unreached() : problem}</Wrong>
        {no ? (
          no.code === 'renew' ? (
            <Button onClick={() => go('/protection')}>{t`Renew it`}</Button>
          ) : (
            <Button onClick={back}>{t`Go back`}</Button>
          )
        ) : !online ? (
          <Button disabled>{t`You’re offline`}</Button>
        ) : away ? (
          <Button busy={q.isFetching} onClick={() => void q.refetch()}>{t`Try again`}</Button>
        ) : (
          <Button busy={busy || (!!ready && !mayPress)} disabled={!ready} onClick={() => void pay()}>
            {busy ? t`Waiting` : same ? t`Pay again` : t`Pay`}
            {busy ? (
              <span className="sr-only">
                <Trans>for your passkey</Trans>
              </span>
            ) : (
              <FaceId size={20} />
            )}
          </Button>
        )}
      </div>
    </Scene>
  )
}

const isThere = (d: Draft): d is Draft & { there: OtherId } => !!d.there && !!d.to
/** The payment, when it's for another network. */
export function useThere() {
  const { id } = useSaved()
  const d = useDraft(id)
  return isThere(d) ? d : undefined
}
