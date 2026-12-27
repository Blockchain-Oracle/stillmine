/**
 * Dollars from a wallet on another network: which wallet, how much, and a last look before that wallet is asked. We find
 * the network for them, so nobody has to remember on which one their money is.
 */
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { toCircle, toStellar } from '@stillmine/core/across/circle'
import { OTHERS, type OtherId, USDC } from '@stillmine/core/config'
import { ACROSS, placeAt } from '@stillmine/core/config/others'
import { fromUnits } from '@stillmine/core/money'
import { listed } from '@stillmine/core/say'
import { parseAmount } from '@stillmine/core/send/check'
import { ON_ITS_WAY } from '@stillmine/core/words'
import { useQuery } from '@tanstack/react-query'
import { type FormEvent, useEffect, useState } from 'react'
import { Redirect, useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { AlertCircle } from '../../icons.tsx'
import { Button, ButtonLink } from '../../parts.tsx'
import { useHome, useMoney, usePaused, useSaved } from '../bindings.tsx'
import { Stuck } from '../connect.tsx'
import { inHand } from '../device.ts'
import { Coins, Steps } from '../drawn.tsx'
import { Title, useOpen } from '../frame.tsx'
import { From } from '../pay/from.tsx'
import { Keys, TypedCoins, useAmount, useKeys } from '../pay/typed.tsx'
import { Fact, Facts, Letter, Soon, Waiting, Wrong } from '../pieces.tsx'
import { Own, useStands } from '../protection/own.tsx'
import { Scene } from '../scene.tsx'
import {
  askingSays,
  isWritten,
  useBringing,
  useMost,
  useSwitched,
  useThere,
  type Written,
} from './bringing.ts'
import { useFlow, writeFlow } from './flow.ts'
import { DollarAt } from './marks.tsx'
import { dollars, inAbout, isSoon, nearly, wayQuery } from './says.ts'
import { WhichWallet } from './which.tsx'

export function FromOther({ step }: { step?: string }) {
  const { id } = useSaved()
  const f = useFlow(id)
  if (!step) return <WhichWallet />
  if (!isWritten(f)) return <Redirect to="/add/from" replace />
  if (step === 'amount') return <HowMuch key={Object.values(f.at).join()} f={f} />
  if (step !== 'check') return <Redirect to="/add/from" replace />
  const units = toCircle(parseAmount(f.amount) ?? 0n)
  const by = f.from && f.at[f.from]
  if (!f.from || !by || units < ACROSS.least) return <Redirect to="/add/from/amount" replace />
  return <Check {...{ f, units, by, from: f.from }} />
}

/* ---- How much ---- */

function HowMuch({ f }: { f: Written }) {
  const { network, id, name } = useSaved()
  const { data: home } = useHome()
  const { online } = useAround()
  const { money } = useMoney()
  const [, go] = useLocation()
  const open = useOpen()
  const state = useStands()
  const keys = useKeys()
  const { places, rich, silent, ready, asks } = useThere(f.at)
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
  // Without any of what pays its fee, their wallet can't even ask them. With very little, it's worth a word.
  const { fuel, stays, most, waits, dry } = useMost(from, its)
  const place = from ? OTHERS[from].name : ''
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
                disabled={!most || waits}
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

/* ---- A last look, and then it's asked ---- */
function Check({ f, from, by, units }: { f: Written; from: OtherId; by: string; units: bigint }) {
  const { network } = useSaved()
  const { online } = useAround()
  const [, go] = useLocation()
  const state = useStands()
  const asks = useBringing({
    ...{ f, from, by, units },
    onSent: (id) => go(`/coming/${id}`, { replace: true }),
  })
  const { held, known, twice, asking, silent, problem, gone, busy, soon, away } = asks
  const place = OTHERS[from].name
  const { name } = f.their
  const amount = dollars(toStellar(units))
  const field = { state, above: t`From ${name}`, held: <Coins amount={exactly(units)} code="USDC" /> }
  if (asking) {
    const { phone } = f.their
    const { at } = asking
    const [title, note] = askingSays({ at, twice: asking.twice, from, name, amount, phone: !!phone })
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
      </Scene>
    )
  }
  return (
    <Scene {...field} says="" step="check" onBack={() => !busy && go('/add/from/amount')}>
      <Title className="sc-title">{t`Check and bring it over`}</Title>
      <p className="sc-say min-h-6">
        {held.data &&
          (twice ? t`${name} asks twice: to allow it, then to send it.` : t`${name} asks you once.`)}
      </p>
      <Facts>
        <Fact name={t`From`} whole={by}>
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
          <Button busy={asks.way.isFetching || held.isFetching} onClick={asks.again}>{t`Try again`}</Button>
        ) : gone ? (
          <Button onClick={() => go('/add/from')}>{t`Connect it again`}</Button>
        ) : (
          <Button busy={busy} disabled={!known || !held.data} onClick={() => void asks.bring()}>
            {t`Bring it over`}
          </Button>
        )}
      </div>
    </Scene>
  )
}
const exactly = (circle: bigint) => dollars(toStellar(circle)).replace(/\u00a0USDC.*$/, '')
