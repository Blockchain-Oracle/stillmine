/**
 * Before a wallet is open: the first page, a wallet being made, one that stopped halfway, the moment it's ready, and the
 * locked one. The same two lines stand on all of them, from the first one drawn to both of them closed.
 */
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { NETWORKS, TIME } from '@stillmine/core/config'
import { linked } from '@stillmine/core/market'
import { toUnits } from '@stillmine/core/money'
import { time } from '@stillmine/core/read/view'
import { ltr } from '@stillmine/core/say'
import { called, ELSEWHERE, type Stopped as Said, short, stopped } from '@stillmine/core/words'
import { stoppedBringing } from '@stillmine/core/words/more'
import { useQueryClient } from '@tanstack/react-query'
import { lazy, type ReactNode, Suspense, useEffect, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { FaceId } from '../../icons.tsx'
import { laterWords, withWords } from '../../language.tsx'
import { Button } from '../../parts.tsx'
import {
  useAroundWallet,
  useHome,
  useMarket,
  useNetwork,
  useNow,
  useOpenOn,
  useSaved,
  useWallet,
} from '../bindings.tsx'
import { writeDraft } from '../draft.ts'
import { openAsk, plain, useAsked } from '../link.ts'
import { NetworkSwitch, otherOf } from '../network.tsx'
import { canTake, usePasskey } from '../outside.tsx'
import { codeOf, exact } from '../pieces.tsx'
import { CopyButton, offline, TextButton, Wrong } from '../pieces-more.tsx'
import { Opening } from '../scene.tsx'
import { useFirstSight } from '../sight.ts'
import { Reaching } from '../sites/logo.tsx'
import { siteName } from '../sites/visit.tsx'
import { cameFor, cameHome } from '../stranger.tsx'
import { nameOf } from '../thing-names.ts'
import { Asking } from './asking.tsx'
import { type Doing, Figure } from './figure.tsx'
import { Gate, Onward } from './gate.tsx'
import { Have, isHave } from './have.tsx'
import { Left } from './left.tsx'
import { Welcome } from './welcome.tsx'
import { Whose } from './whose.tsx'

const opening = withWords(() => import('../send/opening.tsx'), laterWords)
const Arrived = lazy(() => opening().then((m) => ({ default: m.Arrived })))
const IntoNew = lazy(() => opening().then((m) => ({ default: m.IntoNew })))
const Bring = lazy(() => import('./bring.tsx'))
const ConnectAgain = lazy(() => import('./again.tsx'))
const Deposit = lazy(() => import('./deposit.tsx'))

/** What they came for, while a wallet is made for it. */
function useCameFor(): ReactNode {
  const asked = useAsked()
  if (asked?.link.kind === 'take' && asked.held)
    return (
      <>
        <span>{t`Sent to you`}</span>
        <b>{ltr(`${exact(toUnits(asked.held.amount))} ${asked.held.coin.code}`)}</b>
      </>
    )
  if (asked?.link.kind !== 'ask' || !asked.link.ask.amount) return undefined
  const { to, amount, coin } = asked.link.ask
  return (
    <>
      <span>{t`To ${called(to)}`}</span>
      <b>{ltr(`${exact(toUnits(amount))} ${codeOf(coin)}`)}</b>
    </>
  )
}
function useUnder(): ReactNode {
  const { brings } = useWallet()
  const came = useCameFor()
  return brings ? <Whose owner={brings} /> : came
}

/** Which step of the way is happening, for a new wallet and for an address they already had. */
const NEW = ['opening', 'protecting']
const BROUGHT = ['cleaning', 'protecting', 'locking']
/** The real steps, for as far as they got, and how long each of them takes. */
function useSteps(): { says: string; doing: Doing; takes: number[] } {
  const { step, brings } = useWallet()
  const order = brings ? BROUGHT : NEW
  // A new wallet's guard and its lock are one step to look at. They take a few seconds together.
  const seen = !brings && (step === 'locking' || step === 'done') ? 'protecting' : (step ?? '')
  const at = step === 'done' ? order.length - 1 : Math.max(0, order.indexOf(seen))
  const steps: [string, number][] = brings
    ? [
        [t`Ending old permissions`, 12_000],
        [t`Adding your new key`, 16_000],
        [t`Switching your old key off`, 14_000],
      ]
    : [
        [t`Making your Stellar address`, 8_000],
        [t`Making it quantum-safe`, 11_000],
      ]
  const [says, ms] = steps[at] ?? ['', 0]
  return { says, doing: { at, of: order.length, ms }, takes: steps.map(([, ms]) => ms) }
}

export function Start() {
  const { wallet, site } = useAroundWallet()
  const { phase, wallet: before, brings, by, waits, network, adding } = useWallet()
  const { busy, problem, ask, say } = usePasskey()
  const [at, go] = useLocation()
  const [undone, setUndone] = useState<string>()
  /** This browser can't make passkeys, so nothing that needs one is offered. */
  const [never, setNever] = useState(false)
  const asked = useAsked()
  const under = useUnder()
  const other = otherOf(network)
  const both = useOpenOn(other)
  const serves = useOpenOn(network)
  const net = NETWORKS[network].name
  const isFirst = useFirstSight()
  /** The coin they were sent, to go back to. */
  const [looked] = useState(cameFor)
  /** They came with a link, and slid on from it to see what this is. */
  const [beyond, setBeyond] = useState(false)

  if (phase === 'checking-key')
    return (
      <Gate
        of={brings}
        art={
          brings ? (
            <Figure of={brings} badge={<FaceId size={30} />} />
          ) : (
            <Figure>
              <FaceId size={56} />
            </Figure>
          )
        }
        under={under}
        onBack={busy ? undefined : () => [say(undefined), wallet.startOver()]}
        title={t`Check your new passkey`}
        says={
          brings
            ? by
              ? t`It will be the only key to this address, so try it once first.`
              : t`It will be the only key, and your old words stop working. Try it once first.`
            : t`It will be the only key to your wallet, so try it once first.`
        }
        acts={
          <>
            <Wrong>{problem}</Wrong>
            <Button busy={!!busy} onClick={() => ask('make', () => wallet.confirmKey())}>
              {!busy && <FaceId size={22} />} {t`Check my passkey`}
            </Button>
          </>
        }
      />
    )
  if (phase === 'making') return <Making />
  if (phase === 'stopped' && waits)
    return (
      <Suspense fallback={<Opening />}>
        <Deposit address={waits} />
      </Suspense>
    )
  if (phase === 'stopped')
    return (
      <Stopped
        onUndone={(owner, next) => {
          if (next === 'show') setUndone(owner)
          go(next === 'show' ? '/' : by ? '/switch' : '/bring', { replace: true })
        }}
      />
    )
  if (undone)
    return (
      <Gate
        of={undone}
        art={<Figure of={undone} />}
        under={<Whose owner={undone} />}
        title={t`Your old key still works`}
        says={<Trans>We undid it. Anything already ended stays ended.</Trans>}
        acts={<Button onClick={() => setUndone(undefined)}>{t`Done`}</Button>}
      />
    )
  if (at === '/bring' && !site)
    return (
      <Suspense fallback={<Opening onBack={() => go('/')} />}>
        <Bring onBack={() => go('/')} onCreate={() => go('/')} />
      </Suspense>
    )

  const acts = (
    <>
      <Wrong>{isHave(at) ? undefined : problem}</Wrong>
      <Button
        busy={busy === 'make'}
        disabled={!!busy || never}
        onClick={() =>
          // Asked before the passkey: one that opens nothing would stay on their phone.
          serves === false
            ? say(t`New ${net} wallets can’t be made right now. Try again later.`)
            : ask('make', () => wallet.create(network)).then((why) => setNever(why === 'unsupported'))
        }
      >
        {busy !== 'make' && <FaceId size={22} />} {t`Make my wallet`}
      </Button>
      <Button quiet disabled={busy === 'make'} onClick={() => [say(undefined), go('/have')]}>
        {t`I have a wallet`}
      </Button>
    </>
  )
  return (
    <>
      {asked && !asked.aside && !beyond ? (
        <Suspense fallback={<Opening />}>
          <Onward value={() => setBeyond(true)}>
            <Arrived link={asked.link} first={acts} />
          </Onward>
        </Suspense>
      ) : (
        <Welcome
          // Under a drawer it stands still, so what they read there isn't moving behind it.
          rests={isHave(at) || !!busy}
          unfolds={isFirst && !beyond}
          onBefore={asked && beyond ? () => setBeyond(false) : undefined}
          onBack={
            adding
              ? () => void wallet.back()
              : before
                ? () => void wallet.lock()
                : looked
                  ? () => go(looked)
                  : undefined
          }
          side={both ? <NetworkSwitch now={network} onPress={() => void wallet.turn(other)} /> : undefined}
          acts={acts}
        />
      )}
      <Have at={at} {...{ busy, problem, ask, say, never }} />
    </>
  )
}

function Making() {
  const { since, brings, makes, asks } = useWallet()
  const { online } = useAround()
  const { says, doing, takes } = useSteps()
  const now = useNow()
  const under = useUnder()
  const slow = since && now - since > (brings ? TIME.bringing : TIME.making)
  if (asks) return <Asking asks={asks} of={makes} doing={{ ...doing, still: true }} under={under} />
  return (
    <Gate
      of={makes}
      art={
        <Figure of={makes} doing={doing}>
          <FaceId size={56} />
        </Figure>
      }
      under={under}
      title={brings ? t`Protecting your address` : t`Making your wallet`}
      says={
        <>
          <b key={says} className="gt-now">
            {says}
          </b>
          {!online
            ? t`You’re offline. It carries on when you’re back.`
            : slow
              ? t`Taking longer than usual. If it closes, you carry on from here.`
              : brings && t`If it closes, you carry on from here.`}
        </>
      }
      acts={online && !slow && <Left at={doing.at} {...{ takes, since }} />}
    />
  )
}

/** `next`: whether to say it's undone, or go straight to typing the words again. */
function Stopped({ onUndone }: { onUndone: (owner: string, next: 'show' | 'again') => void }) {
  const { wallet } = useAroundWallet()
  const { stopped: why, brings, makes, by, asks, ends, step } = useWallet()
  const { doing } = useSteps()
  const { busy, problem, ask, say } = usePasskey()
  /** The passkey didn't answer, so there has to be a way on without it. */
  const [stuck, setStuck] = useState(false)
  /** Too late to undo: Stellar already shows the old key as off. */
  const [off, setOff] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [connecting, setConnecting] = useState(false)
  // It has to turn back on by itself when the time comes.
  const now = useNow()
  const free = ends && ends > now ? time(ends + 60_000) : undefined
  /** The day it stopped for the day. Tomorrow it can go on. */
  const [day] = useState(() => new Date().toDateString())
  const network = useNetwork()
  const { online } = useAround()
  const under = useUnder()
  const said: Said = off
    ? { title: t`Nearly done`, text: t`Your old key is already off. Carry on to finish.` }
    : brings
      ? stoppedBringing(why, step, by?.name)
      : stopped(why)
  const { again, short: low } = said
  const tomorrow = said.tomorrow && new Date(now).toDateString() === day
  const sure = again && (why?.detail === 'changed' || !why?.detail)
  const halfway: Doing = { ...doing, ...(off && { at: doing.of - 1 }), still: true }
  const its = {
    of: makes,
    art: (
      <Figure of={makes} doing={halfway}>
        <FaceId size={56} />
      </Figure>
    ),
    under,
  }

  const undo = (next: 'show' | 'again') => {
    void ask('undo', async () => {
      const owner = brings ?? ''
      const how = await wallet.undo()
      if (how === 'undone') onUndone(owner, next)
      if (how === 'off') {
        // Off, and not by us: there's nothing here to finish. Its passkey opens it from the first page.
        if (again) return void wallet.startOver().then(() => onUndone('', 'show'))
        setOff(true)
      }
      if (how === 'too-early') say(t`Something we sent can still arrive. Try again in a minute.`)
    }).then((p) => setStuck(!!p))
  }

  // Undoing needs their own wallet as well: it's the one that gave the permission.
  if (asks) return <Asking asks={asks} of={makes} doing={halfway} under={under} />
  if (said.connect && by && connecting)
    return (
      <Suspense fallback={<Opening />}>
        <ConnectAgain by={by} of={makes} under={under} onBack={() => setConnecting(false)} />
      </Suspense>
    )
  if (why?.detail === 'other-window') return <Gate {...its} title={ELSEWHERE.title} says={ELSEWHERE.text} />

  if (leaving)
    return (
      <Gate
        {...its}
        step="leaving"
        onBack={() => setLeaving(false)}
        title={t`Lost that passkey?`}
        says={
          // Once the last step may be out there, that could already be false.
          by ? (
            step === 'locking' ? (
              <Trans>{by.name} may still open your address.</Trans>
            ) : (
              <Trans>{by.name} still opens your address.</Trans>
            )
          ) : step === 'locking' ? (
            <Trans>Your old words may still open your address.</Trans>
          ) : (
            <Trans>Your old words still open your address.</Trans>
          )
        }
        acts={
          <Button
            disabled={!!free}
            onClick={() => {
              void wallet.startOver().then(() => onUndone('', 'again'))
            }}
          >
            {by
              ? free
                ? t`Start again after ${free}`
                : t`Start again`
              : free
                ? t`Type my words after ${free}`
                : t`Type my words again`}
          </Button>
        }
      />
    )

  // Another key controls it, so there's nothing here to finish. If it's one of ours, its passkey opens it.
  if (said.off && brings)
    return (
      <Gate
        {...its}
        title={said.title}
        says={said.text}
        acts={
          <>
            <Wrong>{online ? problem : offline()}</Wrong>
            <Button
              busy={busy === 'open'}
              disabled={!!busy || !online}
              onClick={() =>
                ask('open', async () => {
                  const is = await wallet.open(network)
                  if (is !== 'open')
                    say(t`That passkey is for another wallet. Try the one you made for this address.`)
                })
              }
            >
              {!busy && <FaceId size={22} />} {t`Open it with my passkey`}
            </Button>
            <TextButton
              disabled={!!busy}
              onClick={() => void wallet.startOver().then(() => onUndone('', 'again'))}
            >
              {t`Use another address`}
            </TextButton>
          </>
        }
      />
    )

  return (
    <Gate
      {...its}
      title={said.title}
      says={stuck && said.safe ? said.safe : said.text}
      acts={
        <>
          <Wrong>{online ? problem : offline()}</Wrong>
          {low && brings && <CopyButton text={brings} />}
          {again ? (
            <Button busy={!!busy} disabled={!online || !!free} onClick={() => undo('again')}>
              {!busy && !free && <FaceId size={22} />}{' '}
              {by
                ? free
                  ? t`Look again after ${free}`
                  : t`Look again`
                : sure
                  ? free
                    ? t`Type my words after ${free}`
                    : t`Type my words again`
                  : free
                    ? t`Start again after ${free}`
                    : t`Start again`}
            </Button>
          ) : said.connect && by ? (
            <Button disabled={!!busy || !online} onClick={() => setConnecting(true)}>
              {t`Connect ${by.name}`}
            </Button>
          ) : (
            <Button
              quiet={low}
              busy={busy === 'carry-on'}
              disabled={!!busy || !online || tomorrow}
              onClick={() => ask('carry-on', () => wallet.carryOn()).then((p) => setStuck(!!p))}
            >
              {busy !== 'carry-on' && !tomorrow && <FaceId size={22} />}{' '}
              {tomorrow ? t`Carry on tomorrow` : t`Carry on`}
            </Button>
          )}
          {brings ? (
            ((!again && !off) || stuck) && (
              <div className="gt-pair">
                {!again && !off && (
                  <TextButton
                    busy={busy === 'undo'}
                    disabled={!!busy || !online || !!free}
                    onClick={() => undo('show')}
                  >
                    {free ? t`Undo after ${free}` : t`Undo it`}
                  </TextButton>
                )}
                {stuck && (
                  <TextButton disabled={!!busy} onClick={() => setLeaving(true)}>
                    {t`I don’t have that passkey`}
                  </TextButton>
                )}
              </div>
            )
          ) : (
            <TextButton disabled={!!busy} onClick={() => void wallet.startOver()}>
              {t`Start again`}
            </TextButton>
          )}
        </>
      }
    />
  )
}

/** Shown once, when the wallet is finished. */
export function Made({ onEnter }: { onEnter: (to?: string) => void }) {
  const { network, owner, id } = useSaved()
  const { made } = useWallet()
  const cache = useQueryClient()
  // They're back at it once.
  useEffect(() => cameHome, [])
  // Read while they look at this, so the first money lands the moment they go in.
  const { data: home } = useHome()
  // What was read during the switch still says that the old key is on. Asked again now, and once more when they go in:
  // Stellar's public record can be a moment behind.
  useEffect(() => {
    const again = () => void cache.invalidateQueries({ queryKey: [network, owner, 'home'] })
    again()
    return again
  }, [cache, network, owner])
  const asked = useAsked()
  const came = useCameFor()
  const [looked] = useState(cameFor)
  const { data: market } = useMarket()
  const coin = looked && plain(looked.slice('/coin/'.length))
  const seen = coin && market && linked(market.things, coin)
  const still = made?.brought ? made.still : []
  // It was made to have the money at their link, so that goes in first.
  if (!made?.brought && asked?.link.kind === 'take')
    return (
      <Suspense fallback={<Opening />}>
        <IntoNew text={asked.link.text} onDone={() => onEnter()} />
      </Suspense>
    )
  const its = { of: owner, art: <Figure of={owner} lit closes />, under: <Whose owner={owner} /> }
  // Something to act on comes before anything to admire.
  if (!still)
    return (
      <Gate
        {...its}
        title={t`Protected. Look at Activity`}
        says={<Trans>We couldn’t check for new permissions.</Trans>}
        acts={
          <>
            <Button onClick={() => onEnter('/activity')}>{t`Look at Activity`}</Button>
            <TextButton onClick={() => onEnter()}>{t`Open my wallet`}</TextButton>
          </>
        }
      />
    )
  const [one, ...more] = still
  if (one) {
    const coin = home?.coins.find((c) => c.code === one.code)
    const { code } = one
    return (
      <Gate
        {...its}
        title={
          more.length
            ? plural(still.length, { one: '# permission still works', other: '# permissions still work' })
            : one.name && code && one.amount !== undefined
              ? t`${one.name} can still take ${ltr(`${exact(one.amount)} ${code}`)}`
              : canTake(one)
        }
        says={<Trans>Didn’t allow this? Move it now.</Trans>}
        acts={
          coin && code ? (
            <>
              <Button
                onClick={() => {
                  writeDraft(id, { coin: coin.id })
                  onEnter('/send')
                }}
              >
                {more.length ? t`Move my money` : t`Move my ${code}`}
              </Button>
              <TextButton onClick={() => onEnter()}>{t`Open my wallet`}</TextButton>
            </>
          ) : (
            <Button onClick={() => onEnter()}>{t`Open my wallet`}</Button>
          )
        }
      >
        {!!more.length && (
          <ul className="gt-list">
            {still.map((p) => (
              <li key={[p.contract, p.to, p.of, p.item].join()}>{canTake(p)}</li>
            ))}
          </ul>
        )}
      </Gate>
    )
  }
  return (
    <Gate
      {...its}
      under={made?.brought ? its.under : came}
      title={made?.brought ? t`Same address. New key.` : t`Your wallet is ready`}
      says={
        made?.brought
          ? t`Your old key is off for good. Only you can move this money.`
          : t`Only your passkey can move what’s in it.`
      }
      acts={
        <Button
          onClick={() => {
            if (asked) openAsk(asked.link)
            onEnter(asked ? undefined : looked)
          }}
        >
          {asked
            ? asked.link.kind === 'take'
              ? t`See what you were sent`
              : t`Go to the payment`
            : seen
              ? t`Go to ${nameOf(seen)}`
              : t`Open my wallet`}
        </Button>
      }
    />
  )
}

export function Locked() {
  const { wallet, extension } = useAroundWallet()
  const { wallet: saved } = useWallet()
  const { busy, problem, ask, say } = usePasskey()
  const [at, go] = useLocation()
  const asked = useAsked()
  const came = useCameFor()
  const comes = asked && !asked.later
  const takes = comes && asked.link.kind === 'take'
  const site = extension?.who
  const who = site && siteName(site)
  // The full tab was opened to type words in. Those don't need the passkey that's behind this page.
  const types = !!extension && at === '/bring'
  useEffect(() => {
    if (types) void wallet.startOver()
  }, [types, wallet])
  const isFirst = useFirstSight()
  if (!saved) return null
  const { name, owner } = saved
  const face = <Figure of={owner} lit turns={busy === 'unlock'} unfolds={isFirst && !who} />
  return (
    <>
      <Gate
        of={owner}
        unfolds={isFirst && !who}
        art={who ? <Reaching who={site} is="asks" to={face} /> : face}
        under={takes ? came : <span dir="ltr">{short(owner)}</span>}
        title={
          comes
            ? takes
              ? t`Unlock to take it`
              : t`Unlock to see the payment`
            : who
              ? t`Unlock to answer ${who}`
              : name
        }
        acts={
          <>
            <Wrong>{isHave(at) ? undefined : problem}</Wrong>
            <Button
              busy={busy === 'unlock'}
              disabled={!!busy}
              onClick={() => ask('unlock', () => wallet.unlock())}
            >
              {busy !== 'unlock' && <FaceId size={22} />} {t`Unlock`}
            </Button>
            <TextButton disabled={busy === 'unlock'} onClick={() => [say(undefined), go('/have')]}>
              {t`Another way in`}
            </TextButton>
          </>
        }
      />
      <Have at={at} {...{ busy, problem, ask, say }} locked />
    </>
  )
}
