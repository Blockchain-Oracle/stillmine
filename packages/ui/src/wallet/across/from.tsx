/**
 * Dollars from a wallet on another network: which wallet, how much, and a last look before that wallet is asked. We find
 * the network for them, so nobody has to remember on which one their money is.
 */
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { type Bringing, bringHere, type OtherError } from '@stillmine/core/across/bring'
import { toCircle, toStellar } from '@stillmine/core/across/circle'
import type { Announced } from '@stillmine/core/across/coming'
import { feesThere } from '@stillmine/core/across/other'
import { askThere, follow } from '@stillmine/core/across/phone'
import { OTHERS, type OtherId, USDC } from '@stillmine/core/config'
import { ACROSS, PLACES, placeAt } from '@stillmine/core/config/others'
import { fromUnits } from '@stillmine/core/money'
import { listed } from '@stillmine/core/say'
import { parseAmount } from '@stillmine/core/send/check'
import { ON_ITS_WAY } from '@stillmine/core/words'
import { useQueries, useQuery } from '@tanstack/react-query'
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import { Redirect, useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { AlertCircle } from '../../icons.tsx'
import { Button, ButtonLink } from '../../parts.tsx'
import { useAroundWallet, useHome, useMoney, usePaused, useSaved, useWaited } from '../bindings.tsx'
import { Stuck } from '../connect.tsx'
import { inHand } from '../device.ts'
import { Title, useOpen, useWhileHere } from '../frame.tsx'
import { From } from '../pay/from.tsx'
import { Keys, TypedCoins, useAmount, useKeys } from '../pay/typed.tsx'
import { Fact, Facts, Letter, Soon, TextButton, Waiting, Wrong } from '../pieces.tsx'
import { Own, useStands } from '../protection/own.tsx'
import { Coins, Scene, Steps } from '../scene.tsx'
import { type Flow, newId, useFlow, writeFlow } from './flow.ts'
import type { Their } from './here.ts'
import { keep } from './kept.ts'
import { DollarAt } from './marks.tsx'
import { dollars, holdsQuery, inAbout, isSoon, nearly, wayQuery, whyNot } from './says.ts'
import { WhichWallet } from './which.tsx'

type Written = Flow & { their: Their; by: string }
const isWritten = (f: Flow): f is Written => !!f.their && !!f.by

export function FromOther({ step }: { step?: string }) {
  const { id } = useSaved()
  const f = useFlow(id)
  if (!step) return <WhichWallet />
  if (!isWritten(f)) return <Redirect to="/add/from" replace />
  if (step === 'amount') return <HowMuch key={f.by} f={f} />
  if (step !== 'check') return <Redirect to="/add/from" replace />
  const units = toCircle(parseAmount(f.amount) ?? 0n)
  if (!f.from || units < ACROSS.least) return <Redirect to="/add/from/amount" replace />
  return <Check {...{ f, units, from: f.from }} />
}

/* ---- How much ---- */

/** One slow network doesn't keep the others waiting. */
const ENOUGH = 2_500

/** What that address has on every network we can bring it from, the most first. */
function useThere(by: string, their: Their) {
  const { network } = useSaved()
  // One on a phone has said where it can send from.
  const places = PLACES[network].filter((p) => !their.phone || their.phone.places.includes(p.id))
  const all = useQueries({ queries: places.map((p) => holdsQuery(network, p.id, by)) })
  const waited = useWaited(ENOUGH)
  const rich = places
    .flatMap((p, i) => {
      const its = all[i]?.data
      return its && its.units > 0n ? [{ id: p.id, ...its }] : []
    })
    .sort((a, b) => Number(b.units - a.units))
  const silent = places.flatMap((p, i) => (all[i]?.isError ? [{ id: p.id, again: all[i].refetch }] : []))
  const over = all.every((q) => !q.isPending)
  const ready = over || (waited && rich.length > 0)
  return { places, rich, silent, ready, asks: all.some((q) => q.isFetching) }
}
/** Dollars are what fees are paid with there, so some have to stay. */
const spends = (network: Parameters<typeof placeAt>[0], at: OtherId) => placeAt(network, at).fees === 'USDC'
/** From the smallest unit of what fees are paid with to Circle's, never less than it is. */
const inCircles = (fuel: bigint) => (fuel + 10n ** 12n - 1n) / 10n ** 12n

function HowMuch({ f }: { f: Written }) {
  const { network, id, name } = useSaved()
  const { data: home } = useHome()
  const { online } = useAround()
  const { money } = useMoney()
  const [, go] = useLocation()
  const open = useOpen()
  const state = useStands()
  const keys = useKeys()
  const { places, rich, silent, ready, asks } = useThere(f.by, f.their)
  const [choosing, setChoosing] = useState(false)
  const typed = useAmount(f.amount, (amount) => writeFlow(id, { amount }))
  const back = () => go('/add/from')

  // Chosen once, when they've all answered. One that answers later never takes its place. Where they can't pay the
  // network's own fee, the most dollars are of no use.
  const best = rich.find((r) => r.fuel > 0n) ?? rich[0]
  const from = f.from ?? (ready ? best?.id : undefined)
  useEffect(() => {
    if (!f.from && from) writeFlow(id, { from })
  }, [f.from, from, id])
  // They can show another of their addresses at any time.
  useSwitched(f, id)

  const its = rich.find((r) => r.id === from)
  const fees = useQuery({
    queryKey: [network, 'fees-there', from],
    queryFn: ({ signal }) => feesThere(network, from as OtherId, signal),
    enabled: !!from,
    ...{ staleTime: ACROSS.fresh, retry: 1, meta: { passing: true } },
  })
  const place = from ? OTHERS[from].name : ''
  const stays = from && spends(network, from) ? inCircles(fees.data ?? 0n) : 0n
  const most = its && its.units > stays ? its.units - stays : 0n
  const units = toCircle(parseAmount(f.amount) ?? 0n)
  const asked = usePaused(units >= ACROSS.least ? units : ACROSS.least, 300)
  const way = useQuery({ ...wayQuery(network, from ?? 'base', asked), enabled: !!from })
  const known = way.data

  const wrong =
    !its || !units
      ? undefined
      : units > its.units
        ? t`You don’t have that much there.`
        : units > most
          ? t`Leave ${dollars(toStellar(stays))} for the fee.`
          : units < ACROSS.least
            ? t`Bring at least ${dollars(toStellar(ACROSS.least))}.`
            : undefined
  /** Without any of it, their wallet can't even ask them. With very little, it's worth a word. */
  const fuel = from ? placeAt(network, from).fees : ''
  const dry = !!its && !stays && fees.data !== undefined && its.fuel < fees.data
  const usd = home?.prices[USDC[network]]?.usd
  const above = t`From ${f.their.name}`
  const field = {
    ...{ state, above },
    says: units && usd !== undefined ? money(Number(fromUnits(toStellar(units))) * usd) : '',
  }

  if (ready && !rich.length)
    return (
      <Own step="nothing" onBack={back}>
        <Title className="sc-title">
          {silent.length ? t`No USDC found yet` : t`No USDC in ${f.their.name}`}
        </Title>
        <p className="sc-say">
          {silent.length
            ? t`We couldn’t look on ${listed(silent.map((s) => OTHERS[s.id].name))}.`
            : t`We looked on ${listed(places.map((p) => OTHERS[p.id].name))}. Only USDC can come over.`}
        </p>
        <div className="sc-foot">
          {silent.length ? (
            <Button busy={asks} onClick={() => silent.forEach((s) => void s.again())}>
              {t`Look again`}
            </Button>
          ) : (
            <Button onClick={back}>{t`Another wallet`}</Button>
          )}
        </div>
      </Own>
    )
  if (choosing)
    return (
      <Scene
        {...field}
        step="places"
        held={<Coins amount={typed.shown || '0'} code="USDC" />}
        onBack={() => setChoosing(false)}
      >
        <Title className="sc-title">{t`From which network?`}</Title>
        <ul className="sc-list">
          {rich.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                className="sc-row"
                aria-current={r.id === from || undefined}
                onClick={() => {
                  if (r.id !== from) writeFlow(id, { from: r.id, amount: '' })
                  setChoosing(false)
                }}
              >
                <DollarAt id={r.id} />
                <span className="sc-what">
                  <b>{OTHERS[r.id].name}</b>
                </span>
                <b>{dollars(toStellar(r.units))}</b>
              </button>
            </li>
          ))}
        </ul>
        {!!silent.length && (
          <p className="sc-say">{t`We couldn’t look on ${listed(silent.map((s) => OTHERS[s.id].name))}.`}</p>
        )}
      </Scene>
    )

  /** Refused there, the dollars would wait at the door. So that's asked first. */
  const lacks = home && !home.coins.some((c) => c.id === USDC[network])
  const good = !!its && !!units && !wrong && !(dry && its.fuel === 0n)
  const next = (e: FormEvent) => {
    e.preventDefault()
    if (good && online) go('/add/from/check')
  }
  const arrives = known && units >= ACROSS.least && !wrong ? units - known.most : undefined
  return (
    <Scene
      {...field}
      step="amount"
      held={<TypedCoins of={typed} keys={keys} code="USDC" wrong={!!wrong} />}
      chip={
        wrong && (
          <span className="sc-chip sc-wrong" role="alert">
            <AlertCircle size={18} />
            <span>{wrong}</span>
          </span>
        )
      }
      onBack={back}
    >
      <form onSubmit={next} className="contents">
        <Title className="sr-only">{t`How much?`}</Title>
        {its && place ? (
          <div className="sc-swaps">
            <From
              coin={{ id: USDC[network], code: 'USDC', name: place }}
              mark={<DollarAt id={its.id} />}
              label={t`Change network`}
              says={t`${dollars(toStellar(its.units))} there`}
              onPick={rich.length > 1 || silent.length ? () => setChoosing(true) : undefined}
            >
              <button
                type="button"
                className="wl-pill"
                disabled={!most || (!!stays && !fees.data)}
                onClick={() => {
                  const value = fromUnits(toStellar(most))
                  typed.take({ value, at: value.length })
                }}
              >
                <Trans>Max</Trans>
              </button>
            </From>
            <div className="sc-turn" />
            <From
              coin={{ id: 'here', code: name, name }}
              mark={<Letter of={name} />}
              says={known && inAbout(isSoon(its.id, known.quick))}
            >
              {arrives !== undefined && (
                <b className="sc-gets" data-about={asked !== units || undefined}>
                  {nearly(toStellar(arrives))}
                </b>
              )}
            </From>
          </div>
        ) : (
          <Waiting label={t`Looking on every network`} of={[124, 88]} />
        )}
        <div className="sc-foot">
          <Wrong>{dry && t`You need a little ${fuel} on ${place} for its own fee.`}</Wrong>
          {keys && <Keys of={typed} />}
          {!online ? (
            <Button disabled>{t`You’re offline`}</Button>
          ) : lacks ? (
            <Button
              onClick={() => open('/protection/coin', { typed: USDC[network], meant: USDC[network] })}
            >{t`Add ${'USDC'} first`}</Button>
          ) : (
            <Button type="submit" disabled={!good}>{t`Continue`}</Button>
          )}
        </div>
      </form>
    </Scene>
  )
}

/** Their wallet says so when they pick another of its addresses. Then it's that one's money we're looking at. */
function useSwitched(f: Written, id: string) {
  const { wallet } = f.their
  useEffect(() => {
    // Our server looks at the one on a phone, right before it's asked.
    if (!wallet) return
    const { on, removeListener } = wallet as {
      on?: (e: string, f: (all: string[]) => void) => void
      removeListener?: (e: string, f: (all: string[]) => void) => void
    }
    const changed = ([by]: string[]) =>
      by
        ? by.toLowerCase() !== f.by.toLowerCase() && writeFlow(id, { by, from: undefined, amount: '' })
        : writeFlow(id, { by: undefined, their: undefined })
    on?.call(wallet, 'accountsChanged', changed)
    return () => removeListener?.call(wallet, 'accountsChanged', changed)
  }, [wallet, f.by, id])
}

/* ---- A last look, and then it's asked ---- */
function Check({ f, from, units }: { f: Written; from: OtherId; units: bigint }) {
  const { network, id, owner, guard } = useSaved()
  const { server } = useAroundWallet()
  const { online } = useAround()
  const [, go] = useLocation()
  const state = useStands()
  const here = useWhileHere()
  const [asking, setAsking] = useState<{ at: Bringing; twice: boolean; stop: AbortController }>()
  const [silent, setSilent] = useState(false)
  const [problem, setProblem] = useState<string>()
  const [gone, setGone] = useState(false)
  const [busy, setBusy] = useState(false)
  const pressed = busy || !!asking
  const still = pressed && { refetchInterval: false as const, refetchOnWindowFocus: false }
  const way = useQuery({ ...wayQuery(network, from, units), ...still })
  const held = useQuery({ ...holdsQuery(network, from, f.by), ...still })
  useSwitched(f, id)

  const place = OTHERS[from].name
  const { name } = f.their
  const known = way.data
  const twice = !!held.data && held.data.allowed < units
  const amount = dollars(toStellar(units))
  const soon = !!known && isSoon(from, known.quick)

  /** `again`: our server was asking for it already when a phone threw this page away. */
  const bring = async (again?: Flow['asked']) => {
    const quick = again?.quick ?? known?.quick
    if (quick === undefined || (!again && !known)) return
    const page = here()
    const stop = new AbortController()
    setBusy(true)
    setProblem(undefined)
    const say = { id: f.id, owner, guard, from, by: f.by, units: `${units}` }
    const on = (at: Bringing) => setAsking({ at, twice: again?.twice ?? twice, stop })
    try {
      const { wallet, phone } = f.their
      let hash = ''
      if (phone) {
        // A page that's gone stops following. The next one picks it up, and it goes on without either.
        const signal = AbortSignal.any([stop.signal, page])
        const line = { server, network, phone: phone.id, id: f.id, on, signal, silent: setSilent }
        if (known && !again) {
          const { by: _, ...asks } = say
          await askThere(line, { ...asks, quick, most: `${known.most}` })
          writeFlow(id, { asked: { quick, twice } })
          on('moving')
        }
        hash = await follow(line)
      } else if (wallet && known) {
        const announce = (p: Announced) => server.announce(network, p)
        hash = await bringHere({ network, wallet, say, way: known, signal: stop.signal, announce, on })
      }
      keep({ ...say, quick, hash, network })
      // Whatever became of this page, our server looks for it from here.
      void server.sent(network, say.id, hash).catch(() => undefined)
      if (!page.aborted) go(`/coming/${say.id}`, { replace: true })
      writeFlow(id)
    } catch (e) {
      if (page.aborted || stop.signal.aborted) return
      setAsking(undefined)
      setSilent(false)
      setBusy(false)
      writeFlow(id, { asked: undefined })
      // They were asked to send it, and what came back says neither yes nor no. Only their network knows.
      if ((e as OtherError).why === 'unsure') {
        go(`/coming/${say.id}`, { replace: true })
        return writeFlow(id)
      }
      setProblem(whyNot(e, name, place, placeAt(network, from).fees))
      setGone((e as OtherError).why === 'gone')
      void held.refetch()
    }
  }

  const { asked } = f
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, for a page that was thrown away while it was asked.
  useEffect(() => {
    if (asked) void bring(asked)
  }, [])

  const field = { state, above: t`From ${name}`, held: <Coins amount={exactly(units)} code="USDC" /> }
  if (asking) {
    const { phone } = f.their
    const { at } = asking
    const [title, note]: [string, ReactNode] =
      at === 'moving'
        ? phone
          ? [t`Asking ${name}`, t`Open it on your phone.`]
          : [t`Say yes in ${name}`, t`It has to be on ${place} for this.`]
        : at === 'allowing'
          ? [t`Say yes in ${name}`, t`This one lets Circle take ${amount}. Nothing moves yet.`]
          : at === 'allowed'
            ? [t`Waiting for ${place}`, t`Then ${name} asks once more. Keep this open.`]
            : [
                asking.twice ? t`Now say yes to send it` : t`Say yes in ${name}`,
                t`After that you can close this.`,
              ]
    return (
      <Scene {...field} says="" step="asking">
        <Title className="sc-title">{title}</Title>
        <Steps
          steps={[
            ...(asking.twice ? [{ name: t`Allow it`, ms: 20_000 }] : []),
            { name: t`Send it`, ms: 20_000 },
            { name: t`Bring it here`, ms: 30_000 },
          ]}
          done={asking.twice && at === 'sending' ? 1 : 0}
        />
        <p className="sc-say min-h-12" role="status">
          {silent ? t`No answer from our server. What you say yes to in ${name} still counts.` : note}
        </p>
        <Stuck
          key={at}
          first={
            phone?.link &&
            inHand() &&
            at !== 'allowed' && <ButtonLink href={phone.link}>{t`Open ${name}`}</ButtonLink>
          }
          onStop={() => {
            asking.stop.abort()
            if (phone) void server.phones.stop(network, phone.id).catch(() => undefined)
            // Its question may still be open somewhere, and a late yes would send it. Our server keeps looking for that
            // one, so another try gets a number of its own.
            writeFlow(id, { asked: undefined, ...((at === 'sending' || phone) && { id: newId() }) })
            setAsking(undefined)
            setSilent(false)
            setBusy(false)
            void held.refetch()
          }}
        >
          {(at === 'allowed' || phone) && t`Stop`}
        </Stuck>
      </Scene>
    )
  }
  const away = way.isError || held.isError
  return (
    <Scene {...field} says="" step="check" onBack={() => !busy && go('/add/from/amount')}>
      <Title className="sc-title">{t`Check and bring it over`}</Title>
      <p className="sc-say min-h-6">
        {held.data &&
          (twice ? t`${name} asks twice: to allow it, then to send it.` : t`${name} asks you once.`)}
      </p>
      <Facts>
        <Fact name={t`From`} whole={f.by}>
          {place}
        </Fact>
        <Fact name={t`Arrives`}>
          {known ? (
            <>
              {known.most ? t`At least ${dollars(toStellar(units - known.most))}` : amount}
              <small>{inAbout(soon)}</small>
            </>
          ) : away || !online ? (
            '—'
          ) : (
            <Soon label={t`Checking`} />
          )}
        </Fact>
        <Fact name={t`Fee`}>
          {known ? (
            <>
              {known.most ? t`Up to ${dollars(toStellar(known.most))}` : t`None`}
              <small>{t`And ${place}’s own, in ${placeAt(network, from).fees}`}</small>
            </>
          ) : away || !online ? (
            '—'
          ) : (
            <Soon label={t`Checking`} />
          )}
        </Fact>
      </Facts>
      <div className="sc-foot">
        <Wrong>{away && online ? t`Couldn’t reach ${place}. Nothing was sent.` : problem}</Wrong>
        {!online ? (
          <Button disabled>{ON_ITS_WAY.offline.title}</Button>
        ) : away ? (
          <Button
            busy={way.isFetching || held.isFetching}
            onClick={() => [void way.refetch(), void held.refetch()]}
          >{t`Try again`}</Button>
        ) : gone ? (
          <Button onClick={() => go('/add/from')}>{t`Connect it again`}</Button>
        ) : (
          <Button busy={busy} disabled={!known || !held.data} onClick={() => void bring()}>
            {t`Bring it over`}
          </Button>
        )}
      </div>
    </Scene>
  )
}
const exactly = (circle: bigint) => dollars(toStellar(circle)).replace(/\u00a0USDC.*$/, '')
