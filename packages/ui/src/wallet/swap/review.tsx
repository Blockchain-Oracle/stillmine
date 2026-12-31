/**
 * The last look before it happens. What stands here when they say yes is exactly what's signed, and while their passkey
 * or their other wallet is asking, nothing on it changes.
 */
import { t } from '@lingui/core/macro'
import { isSame } from '@stillmine/core/across/address'
import { toStellar } from '@stillmine/core/across/circle'
import { NETWORKS, OTHERS, type OtherId, RESERVE, SWAP, TIME, USDC } from '@stillmine/core/config'
import { ACROSS, placeAt } from '@stillmine/core/config/others'
import type { Action, Out, Reason, Swap } from '@stillmine/core/flow'
import { findCoins } from '@stillmine/core/read/assets'
import { ltr, percent } from '@stillmine/core/say'
import { atLeast } from '@stillmine/core/swap/check'
import { Happened, type Prepared, type Wallet, WouldFail } from '@stillmine/core/wallet'
import { ago, changeStopped, fixOf, whyOf } from '@stillmine/core/words'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useEffect, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { Button, ButtonLink } from '../../parts.tsx'
import { askingSays, useBringing, type Written } from '../across/bringing.ts'
import { paidThere } from '../across/places.tsx'
import { inAbout, whoQuery } from '../across/says.ts'
import { useAroundWallet, useHome, useMaker, useNow, useSaved, useWallet } from '../bindings.tsx'
import { Stuck } from '../connect.tsx'
import { inHand } from '../device.ts'
import { useWhileHere } from '../frame.tsx'
import { approving, unreached } from '../pay/explain.ts'
import { exact } from '../pieces.tsx'
import { TextButton } from '../pieces-more.tsx'
import { Address, Foot, Line, Lines, Moving, many, Two, Way } from './deal.tsx'
import { fixSwap, trying, useLost, useRoute, whySwap } from './says.ts'
import type { Sides } from './sides.ts'
import { Slide } from './slide.tsx'

interface Asks {
  sides: Sides
  /** Something else is asking them now, so the drawer stays. */
  onBusy: (busy: boolean) => void
  /** Back to the card, to change something. */
  onBack: () => void
  /** It's approved, or an earlier try of it went through after all. */
  onSee: (id: string) => void
}

/* ---- One coin for another ---- */

/** What both ways of swapping have to say. `press`: missing while it can't be pressed. */
interface Ready {
  gets?: bigint
  least?: bigint
  busy: boolean
  /** Their passkey is asking. After it, a coin can still be on its way into the wallet. */
  asks: boolean
  no?: Reason
  away: boolean
  problem?: string
  again: () => void
  retries: boolean
  press?: () => void
}
function SwapView({
  sides,
  what,
  of: r,
  about,
  children,
  onBack,
}: Pick<Asks, 'sides' | 'onBack'> & { what: Swap; of: Ready; about?: string; children?: ReactNode }) {
  const { online } = useAround()
  const [, go] = useLocation()
  const gives = BigInt(what.amount)
  const price = r.gets === undefined ? undefined : { gives, gets: r.gets }
  const { lost, tells, big, waits, alone, unheard } = useLost(what.coin.id, what.into.id, price)
  const says = r.no
    ? [`${whySwap(r.no)}.`, t`Nothing was sent.`, fixSwap(r.no)].filter(Boolean).join(' ')
    : tells
      ? `${t`You lose about ${percent(lost, 0)} on this swap`}. ${
          big
            ? t`This much at once moves the price. A smaller amount loses less.`
            : t`Few people trade these two, so the price is poor.`
        }`
      : (about ??
        (alone
          ? t`Nobody else has a price for these two, so we can’t say if it’s a good one.`
          : unheard
            ? t`We couldn’t compare this price with another one.`
            : undefined))
  const off = !r.press || waits
  /** Nothing can be approved now, so all there is to say is why. */
  const stuck = !!r.no || (r.away && online)
  const slide = (
    <Slide
      says={r.busy ? (r.asks ? t`Waiting for your passkey` : t`Adding ${what.into.code}`) : t`Slide to swap`}
      {...{ off }}
      busy={r.busy}
      asks={r.asks}
      onYes={() => r.press?.()}
    />
  )
  return (
    <div className="ck">
      <Moving of={sides} done={0} state="ready" />
      <Two
        of={sides}
        {...{ gives }}
        gets={r.gets}
        waits={r.away || !online || r.no ? undefined : t`Getting the price`}
      />
      {says && (r.no || !stuck) && (
        <p className="ck-says" data-warns={!!r.no || !!tells || undefined} role={r.no ? 'alert' : undefined}>
          {says}
        </p>
      )}
      {!stuck && (
        <Lines>
          <Line name={t`At least`}>{r.least === undefined ? '—' : many(r.least, what.into.id)}</Line>
          {children}
          <Line name={t`Network fee`}>{t`Paid by Stillmine`}</Line>
        </Lines>
      )}
      <Foot wrong={r.away && online ? unreached() : r.problem}>
        {r.no ? (
          r.no.code === 'renew' ? (
            <Button onClick={() => go('/protection')}>{t`Renew it`}</Button>
          ) : (
            <Button onClick={onBack}>{t`Go back`}</Button>
          )
        ) : !online ? (
          <Button disabled>{t`You’re offline`}</Button>
        ) : r.away ? (
          <Button busy={r.retries} onClick={r.again}>{t`Try again`}</Button>
        ) : tells === 'asks' && !r.busy ? (
          // This much has to be meant, so the easy way is back.
          <>
            <Button onClick={onBack}>{t`Change the amount`}</Button>
            <TextButton disabled={off} onClick={() => r.press?.()}>{t`Swap anyway`}</TextButton>
          </>
        ) : (
          slide
        )}
      </Foot>
    </div>
  )
}

/** Tried out on Stellar with their own coins first, so it's known that it works. */
export function HeldSwap({ what, of, ...at }: Asks & { what: Swap; of?: string }) {
  const { onBusy, onSee } = at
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
    ...trying(wallet, { network, owner }, what, of),
    ...(busy && { refetchInterval: false, refetchOnWindowFocus: false, refetchOnReconnect: false }),
  })
  const ready = pressed ?? q.data
  const is = ready?.what.kind === 'swap' ? ready.what : undefined
  const no = !busy && q.error instanceof WouldFail ? q.error.reason : undefined
  const over = q.error instanceof Happened ? q.error.id : undefined
  const away = !busy && q.isError && !no && !over
  /** They were in another tab. The new price comes first. */
  const old = now - q.dataUpdatedAt > 2 * SWAP.fresh
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as soon as it's known
  useEffect(() => {
    if (over) onSee(over)
  }, [over])

  const press = async () => {
    const p = q.data
    if (!p) return
    const page = here()
    setPressed(p)
    setProblem(undefined)
    onBusy(true)
    try {
      const made = await wallet.pay(p, page)
      // Its number is used now. Kept, the next swap like it would be taken for this one.
      cache.removeQueries({ queryKey: [network, owner, 'swap'] })
      if (!page.aborted) onSee(made)
    } catch (e) {
      if (page.aborted) return
      if (e instanceof Happened) return onSee(e.id)
      setProblem(approving(e))
      setPressed(undefined)
      void q.refetch()
    } finally {
      onBusy(false)
    }
  }
  return (
    <SwapView
      {...at}
      what={what}
      of={{
        ...(is && { gets: BigInt(is.gets), least: BigInt(is.least) }),
        ...{ busy, asks: true, no, away, problem, again: () => void q.refetch(), retries: q.isFetching },
        ...(ready && !old && online && !away && { press: () => void press() }),
      }}
    />
  )
}

/**
 * A coin this wallet has never held. Stellar wants it added first, and the same yes is for both. Nothing can be tried
 * out before that, so the price is the exchange's own word, and what they said yes to is the least they get.
 */
export function NewSwap({ what, ...at }: Asks & { what: Swap }) {
  const { onBusy, onSee } = at
  const { wallet, server } = useAroundWallet()
  const { network, owner } = useSaved()
  const { change } = useWallet()
  const { online } = useAround()
  const cache = useQueryClient()
  const here = useWhileHere()
  const maker = useMaker()
  const now = useNow()
  const [problem, setProblem] = useState<string>()
  const [pressed, setPressed] = useState<{ gets: bigint }>()
  const busy = !!pressed
  const { into } = what
  const q = useRoute(what.coin.id, into.id, BigInt(what.amount))
  const price = pressed ?? (q.data?.gives === BigInt(what.amount) ? q.data : undefined)
  const least = price && atLeast(price.gets, what.moves)
  const coin = useQuery({
    queryKey: ['coins', network, into.id],
    queryFn: ({ signal }) => findCoins(NETWORKS[network], into.id, signal),
    ...{ staleTime: 5 * 60_000, retry: 1, meta: { passing: true } },
  })
  const facts = coin.data?.find((c) => c.id === into.id)
  const issuer = into.id.split(':')[1] ?? ''
  // The lists are about Mainnet, so they say nothing on Testnet.
  const who = useQuery({
    queryKey: ['known', issuer],
    queryFn: async () => (await server.known(issuer)) ?? null,
    enabled: network === 'mainnet',
    ...{ refetchInterval: false, retry: 1, retryDelay: 300, meta: { passing: true } },
  })
  const old = now - q.dataUpdatedAt > 2 * SWAP.fresh
  const none = q.data === null
  const away = !busy && ((q.isError && !price) || (coin.isError && !facts))

  const press = async () => {
    if (!price || least === undefined) return
    const page = here()
    setPressed(price)
    setProblem(undefined)
    onBusy(true)
    try {
      const made = await wallet.swapInto({ ...what, gets: `${price.gets}`, least: `${least}` }, page)
      cache.removeQueries({ queryKey: [network, owner, 'swap'] })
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
        setProblem(e instanceof WouldFail ? `${whySwap(e.reason)}. ${fixSwap(e.reason) ?? ''}` : approving(e))
      // The coin is in by now, or nothing happened at all. Either way there's nothing left to watch.
      if (wallet.get().change) await wallet.seen().catch(() => undefined)
    } finally {
      setPressed(undefined)
      onBusy(false)
    }
  }
  const no: Reason | undefined = facts?.asks
    ? { code: 'not-accepted' }
    : none
      ? { code: 'no-route' }
      : undefined
  const may = !!price && !!facts && !old && online && !away && !no && !who.isLoading
  return (
    <SwapView
      {...at}
      what={what}
      about={
        who.data?.stop === 'fraud'
          ? t`People have reported whoever made this coin for fraud.`
          : busy && change
            ? t`Adding ${into.code} takes about 30 seconds. Keep this open until it’s swapped.`
            : t`This wallet doesn’t have ${into.code} yet, so the same yes adds it.`
      }
      of={{
        ...(price && { gets: price.gets, least }),
        ...{ busy, asks: !change, no, away, problem },
        again: () => [void q.refetch(), void coin.refetch()],
        retries: q.isFetching || coin.isFetching,
        ...(may && { press: () => void press() }),
      }}
    >
      <Line name={t`Made by`}>
        <span title={issuer}>{maker({ id: into.id, issuer })}</span>
      </Line>
      <Line name={t`Stellar’s deposit`}>{t`${ltr(`${exact(RESERVE.each)} XLM`)}, on us`}</Line>
      {facts?.freezes && <Line name={t`Its maker can`}>{t`Freeze it or take it back`}</Line>}
    </SwapView>
  )
}

/* ---- Dollars to another network ---- */

/** Tried out on Stellar with their own dollars. What comes back is exactly what they'd sign. */
export const leaving = (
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

export function BridgeOut({ what, of, sides, ...at }: Asks & { what: Out; of?: string }) {
  const { onBusy, onBack, onSee } = at
  const { wallet } = useAroundWallet()
  const { actions } = useWallet()
  const { network, owner } = useSaved()
  const { online } = useAround()
  const { data: home } = useHome()
  const cache = useQueryClient()
  const [, go] = useLocation()
  const here = useWhileHere()
  const now = useNow()
  const [problem, setProblem] = useState<string>()
  const [pressed, setPressed] = useState<{ p: Prepared; same?: Action }>()
  const busy = !!pressed
  const q = useQuery({
    ...leaving(wallet, { network, owner }, what, of),
    ...(busy && { refetchInterval: false, refetchOnWindowFocus: false, refetchOnReconnect: false }),
  })
  const who = useQuery(whoQuery(network, what.there, what.to)).data?.is
  const ready = pressed?.p ?? q.data
  const is = ready?.what.kind === 'out' ? ready.what : undefined
  const no = !busy && q.error instanceof WouldFail ? q.error.reason : undefined
  const over = q.error instanceof Happened ? q.error.id : undefined
  const away = !busy && q.isError && !no && !over
  const old = now - q.dataUpdatedAt > 2 * ACROSS.fresh
  const same = pressed ? pressed.same : lately(actions, what, now)
  const place = OTHERS[what.there].name
  const known = !home?.history || paidThere(home.history.rows).some((p) => isSame(p.to, what.to))
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as soon as it's known
  useEffect(() => {
    if (over) onSee(over)
  }, [over])

  const press = async () => {
    const p = q.data
    if (!p) return
    const page = here()
    setPressed({ p, ...(same && { same }) })
    setProblem(undefined)
    onBusy(true)
    try {
      const made = await wallet.pay(p, page)
      // Its number is used now. Kept, the next one like it would be taken for this one.
      cache.removeQueries({ queryKey: [network, owner, 'out'] })
      if (!page.aborted) onSee(made)
    } catch (e) {
      if (page.aborted) return
      if (e instanceof Happened) return onSee(e.id)
      setProblem(approving(e))
      setPressed(undefined)
      void q.refetch()
    } finally {
      onBusy(false)
    }
  }
  const says = no
    ? [`${whyOf(no)}.`, t`Nothing was sent.`, fixOf(no)].filter(Boolean).join(' ')
    : same
      ? t`You sent the same amount here ${ago(same.at, now)}.`
      : who === 'app'
        ? t`This is an app on ${place}, not a person. Only pay it if it asked you to.`
        : who === 'new'
          ? t`Nobody has used this address yet, so check it’s right.`
          : known
            ? undefined
            : t`First time here? Try a small amount first.`
  const lands = is && BigInt(is.amount) - BigInt(is.fee)
  const stuck = !!no || (away && online)
  return (
    <div className="ck">
      <Moving of={sides} done={0} state="ready" />
      <Two
        of={sides}
        gives={BigInt(what.amount)}
        gets={lands}
        waits={away || !online || no ? undefined : t`Checking`}
      />
      {says && (no || !stuck) && (
        <p
          className="ck-says"
          data-warns={!!no || !!same || who === 'app' || undefined}
          role={no ? 'alert' : undefined}
        >
          {says}
        </p>
      )}
      {!stuck && (
        <Lines>
          <Line name={t`To`}>
            <Address of={what.to} />
          </Line>
          <Line name={t`Bridge fee`}>{is ? many(is.fee, what.coin.id) : '—'}</Line>
          <Line name={t`Network fee`}>{t`Paid by Stillmine`}</Line>
          <Line name={t`Arrives`}>{inAbout(true)}</Line>
        </Lines>
      )}
      <Foot wrong={away && online ? unreached() : problem}>
        {no ? (
          no.code === 'renew' ? (
            <Button onClick={() => go('/protection')}>{t`Renew it`}</Button>
          ) : (
            <Button onClick={onBack}>{t`Go back`}</Button>
          )
        ) : !online ? (
          <Button disabled>{t`You’re offline`}</Button>
        ) : away ? (
          <Button busy={q.isFetching} onClick={() => void q.refetch()}>{t`Try again`}</Button>
        ) : (
          <Slide
            says={busy ? t`Waiting for your passkey` : same ? t`Slide to bridge again` : t`Slide to bridge`}
            {...{ busy }}
            asks
            off={!ready || old}
            onYes={() => void press()}
          />
        )}
      </Foot>
    </div>
  )
}

/* ---- Dollars from another network ---- */

/** Their other wallet asks them, so there's no slide here: the yes is given over there. */
export function BridgeIn({
  sides,
  f,
  from,
  by,
  units,
  onBusy,
  onSee,
  onWallets,
}: Omit<Asks, 'onBack'> & {
  f: Written
  from: OtherId
  by: string
  /** In Circle's units. */
  units: bigint
  onWallets: () => void
}) {
  const { network } = useSaved()
  const { online } = useAround()
  const asks = useBringing({ f, from, by, units, onSent: onSee })
  const { held, known, twice, asking, silent, problem, gone, busy, soon, least, away } = asks
  const place = OTHERS[from].name
  const { name, phone } = f.their
  const coin = USDC[network]
  const amount = many(toStellar(units), coin)
  const stays = busy || !!asking
  // biome-ignore lint/correctness/useExhaustiveDependencies: told whenever it changes
  useEffect(() => {
    onBusy(stays)
    return () => onBusy(false)
  }, [stays])

  if (asking) {
    const { at } = asking
    const [title, note] = askingSays({ at, twice: asking.twice, from, name, amount, phone: !!phone })
    const steps = [...(asking.twice ? [t`Allow it`] : []), t`Send it`, t`Arrive on ${'Stellar'}`]
    return (
      <div className="ck">
        <Moving of={sides} done={0.08} state="moving" />
        <p className="go-says">
          <b>{title}</b>
          <span role="status">
            {silent ? t`No answer from our server. What you say yes to in ${name} still counts.` : note}
          </span>
        </p>
        <Way steps={steps} done={asking.twice && at === 'sending' ? 1 : 0} />
        {/* Once it's on its way there's nothing left to stop. */}
        {at !== 'signed' && (
          <Stuck
            key={at}
            first={
              phone?.link &&
              inHand() &&
              at !== 'allowed' && <ButtonLink href={phone.link}>{t`Open ${name}`}</ButtonLink>
            }
            onStop={asks.stop}
          >
            {(at === 'allowed' || phone) && t`Stop`}
          </Stuck>
        )}
      </div>
    )
  }
  const missing = away || !online
  return (
    <div className="ck">
      <Moving of={sides} done={0} state="ready" />
      <Two of={sides} gives={toStellar(units)} gets={least} waits={missing ? undefined : t`Checking`} />
      {!(away && online) && (
        <>
          <p className="ck-says">
            {held.data &&
              (twice ? t`${name} asks twice: to allow it, then to send it.` : t`${name} asks you once.`)}
          </p>
          <Lines>
            <Line name={t`From`}>
              <Address of={by} />
            </Line>
            <Line name={t`Bridge fee`}>
              {known ? (known.most ? t`Up to ${many(toStellar(known.most), coin)}` : t`None`) : '—'}
            </Line>
            <Line name={t`Network fee`}>{t`${place}’s own, in ${placeAt(network, from).fees}`}</Line>
            <Line name={t`Arrives`}>{known ? inAbout(soon) : '—'}</Line>
          </Lines>
        </>
      )}
      <Foot wrong={away && online ? t`Couldn’t reach ${place}. Nothing was sent.` : problem}>
        {!online ? (
          <Button disabled>{t`You’re offline`}</Button>
        ) : away ? (
          <Button busy={asks.way.isFetching || held.isFetching} onClick={asks.again}>{t`Try again`}</Button>
        ) : gone ? (
          <Button onClick={onWallets}>{t`Connect it again`}</Button>
        ) : (
          <Button busy={busy} disabled={!known || !held.data} onClick={() => void asks.bring()}>
            {t`Approve in ${name}`}
          </Button>
        )}
      </Foot>
    </div>
  )
}
