/** From nothing to a quantum-safe wallet. The coin stays where it is, the work goes on under it, and the light comes on. */

import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { TIME } from '@stillmine/core/config'
import { time } from '@stillmine/core/read/view'
import { ltr } from '@stillmine/core/say'
import { ELSEWHERE, type Stopped as Said, short, stopped, stoppedBringing } from '@stillmine/core/words'
import { useQueryClient } from '@tanstack/react-query'
import { lazy, Suspense, useEffect, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../../data.tsx'
import { FaceId } from '../../../icons.tsx'
import { Button } from '../../../parts.tsx'
import { BigAddress } from '../../address.tsx'
import {
  useAroundWallet,
  useHome,
  useNetwork,
  useNow,
  useOpenOn,
  useSaved,
  useToWords,
  useWallet,
} from '../../bindings.tsx'
import { writeDraft } from '../../draft.ts'
import { type Step, Steps } from '../../drawn.tsx'
import { Title } from '../../frame.tsx'
import { openAsk, useAsked } from '../../link.ts'
import { NetworkSwitch, otherOf } from '../../network.tsx'
import { onTop } from '../../on-top.tsx'
import { canTake, usePasskey } from '../../outside.tsx'
import { CopyButton, exact, offline, TextButton, Wrong } from '../../pieces.tsx'
import { Opening, Scene } from '../../scene.tsx'
import { MoneyAt } from '../../theirs-money.tsx'
import { NotTyped } from './not-typed.tsx'

const Arrived = lazy(() => import('../../send/opening.tsx').then((m) => ({ default: m.Arrived })))
const Bring = lazy(() => import('./bring.tsx'))
const Connect = lazy(() => import('./connect.tsx').then((m) => ({ default: m.ConnectPage })))
const ConnectAgain = lazy(() => import('./connect.tsx').then((m) => ({ default: m.ConnectAgain })))
const TheyAsk = lazy(() => import('./asks.tsx').then((m) => ({ default: m.TheyAsk })))
/** The money at the address they're bringing, the same as when they looked at it. */
const Its = ({ owner }: { owner: string }) => <MoneyAt network={useNetwork()} owner={owner} />
const Deposit = lazy(() => import('./deposit.tsx'))
const IntoNew = lazy(() => import('../../send/opening.tsx').then((m) => ({ default: m.IntoNew })))

/** What stays on the field while a wallet is made: the money at the address they're bringing, or what they came to pay. */
function useOnTop() {
  const { brings } = useWallet()
  const asked = useAsked()
  return brings ? { above: short(brings), held: <Its owner={brings} /> } : onTop(asked)
}

/** Which step of the list is happening, for a new wallet and for an address they already had. */
const NEW = ['opening', 'protecting']
const BROUGHT = ['cleaning', 'protecting', 'locking']

export function Start() {
  const { wallet, site } = useAroundWallet()
  const { phase, wallet: before, brings, by, waits, network, adding } = useWallet()
  const { busy, problem, ask, say } = usePasskey()
  const [at, go] = useLocation()
  const toWords = useToWords()
  const [undone, setUndone] = useState<string>()
  /** This browser can't make passkeys, so nothing that needs one is offered. */
  const [never, setNever] = useState(false)
  const asked = useAsked()
  const top = useOnTop()
  const other = otherOf(network)
  const both = useOpenOn(other)

  if (phase === 'checking-key')
    return (
      <Scene state="not-yet" {...top}>
        <Title className="sc-title">{t`Check your new passkey`}</Title>
        <p className="sc-say">
          {brings
            ? by
              ? t`It will be the only key to this address, so try it once first.`
              : t`It will be the only key, and your old words stop working. Try it once first.`
            : t`It will be the only key to your wallet, so try it once first.`}
        </p>
        <div className="sc-foot">
          <Wrong>{problem}</Wrong>
          <Button busy={!!busy} onClick={() => ask('make', () => wallet.confirmKey())}>
            {!busy && <FaceId size={22} />} {t`Check my passkey`}
          </Button>
          <TextButton
            disabled={!!busy}
            onClick={() => {
              say(undefined)
              void wallet.startOver()
            }}
          >
            {t`Start again`}
          </TextButton>
        </div>
      </Scene>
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
      <Scene state="not-yet" held={<BigAddress of={undone} />}>
        <Title className="sc-title">{t`Your old key still works`}</Title>
        <p className="sc-say">
          <Trans>We undid it. Anything already ended stays ended.</Trans>
        </p>
        <div className="sc-foot">
          <Button onClick={() => setUndone(undefined)}>{t`Done`}</Button>
        </div>
      </Scene>
    )
  if (at === '/bring')
    return (
      <Suspense fallback={<Opening onBack={() => go('/')} />}>
        <Bring onBack={() => go('/')} onCreate={() => go('/')} />
      </Suspense>
    )

  if (site && at === '/connect')
    return (
      <Suspense fallback={<Opening onBack={() => go('/')} />}>
        <Connect onBack={() => go('/')} onCreate={() => go('/')} />
      </Suspense>
    )
  if (site && at === '/words') return <NotTyped onBack={() => go('/')} />

  const ways = (
    <div className="sc-foot">
      <Wrong>{problem}</Wrong>
      <Button
        busy={busy === 'make'}
        disabled={!!busy || never}
        onClick={() =>
          ask('make', () => wallet.create(network)).then((why) => setNever(why === 'unsupported'))
        }
      >
        {busy !== 'make' && <FaceId size={22} />} {t`Make my wallet`}
      </Button>
      <Button quiet disabled={!!busy || never} onClick={() => go(site ? '/connect' : '/bring')}>
        {site ? t`Connect my wallet` : t`I have a Stellar address`}
      </Button>
      <div className="sc-pairs">
        <TextButton
          busy={busy === 'open'}
          disabled={!!busy}
          onClick={() =>
            ask('open', async () => {
              const is = await wallet.open(network)
              if (is === 'none') say(t`That passkey has no Stillmine wallet.`)
              if (is === 'unfinished') say(t`That wallet was never finished. Use your address again.`)
            })
          }
        >
          {t`Open my wallet`}
        </TextButton>
        {!never && (
          <TextButton disabled={!!busy} onClick={toWords}>
            {t`Use backup words`}
          </TextButton>
        )}
      </div>
    </div>
  )
  if (asked && !asked.aside)
    return (
      <Suspense fallback={<Opening />}>
        <Arrived link={asked.link} first={ways} />
      </Suspense>
    )
  return (
    <Scene
      title={t`Start with your face or finger`}
      onBack={adding ? () => void wallet.back() : before && (() => void wallet.lock())}
      {...(both && { side: <NetworkSwitch now={network} onPress={() => void wallet.turn(other)} /> })}
    >
      <p className="sc-say">
        {site
          ? t`It makes your wallet, quantum-safe from its first minute. There’s nothing to install.`
          : t`It makes your wallet, quantum-safe from its first minute.`}
      </p>
      {ways}
    </Scene>
  )
}

/** The real steps, for as far as they got. Each says what is done, never that it's done. */
function useSteps() {
  const { step, brings } = useWallet()
  const order = brings ? BROUGHT : NEW
  // A new wallet's guard and its lock are one step to look at. They take a few seconds together.
  const seen = !brings && (step === 'locking' || step === 'done') ? 'protecting' : (step ?? '')
  const at = step === 'done' ? order.length - 1 : Math.max(0, order.indexOf(seen))
  const steps: Step[] = brings
    ? [
        { name: t`End old permissions`, ms: 12_000 },
        { name: t`Add your new key`, ms: 16_000 },
        { name: t`Switch your old key off`, ms: 14_000 },
      ]
    : [
        { name: t`Make your Stellar address`, ms: 8_000 },
        { name: t`Make it quantum-safe`, ms: 11_000 },
      ]
  return { steps, at }
}

function Making() {
  const { since, brings, asks } = useWallet()
  const { online } = useAround()
  const { steps, at } = useSteps()
  const now = useNow()
  const slow = since && now - since > (brings ? TIME.bringing : TIME.making)
  const its = useOnTop()
  if (asks)
    return (
      <Scene state="not-yet" {...its}>
        <Suspense>
          <TheyAsk asks={asks} />
        </Suspense>
      </Scene>
    )
  return (
    <Scene state="not-yet" {...its}>
      <Title className="sc-title">{brings ? t`Protecting your address` : t`Making your wallet`}</Title>
      <Steps steps={steps} done={at} waits={!online} />
      <p className="sr-only" role="status">
        {steps[at]?.name}
      </p>
      <p className="sc-say" role="status">
        {!online
          ? t`You’re offline. It carries on when you’re back.`
          : slow
            ? t`Taking longer than usual. If it closes, you carry on from here.`
            : brings
              ? t`About a minute. If it closes, you carry on from here.`
              : t`About 20 seconds.`}
      </p>
    </Scene>
  )
}

/** `next`: whether to say it's undone, or go straight to typing the words again. */
function Stopped({ onUndone }: { onUndone: (owner: string, next: 'show' | 'again') => void }) {
  const { wallet } = useAroundWallet()
  const { stopped: why, brings, by, asks, ends, step } = useWallet()
  const { steps, at } = useSteps()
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
  const said: Said = off
    ? { title: t`Nearly done`, text: t`Your old key is already off. Carry on to finish.` }
    : brings
      ? stoppedBringing(why, step, by?.name)
      : stopped(why)
  const { again, short: low } = said
  const tomorrow = said.tomorrow && new Date(now).toDateString() === day
  const sure = again && (why?.detail === 'changed' || !why?.detail)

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

  const its = useOnTop()
  // Undoing needs their own wallet as well: it's the one that gave the permission.
  if (asks)
    return (
      <Scene state="not-yet" {...its}>
        <Suspense>
          <TheyAsk asks={asks} />
        </Suspense>
      </Scene>
    )

  if (said.connect && by && connecting)
    return (
      <Suspense fallback={<Opening />}>
        <ConnectAgain {...its} by={by} onBack={() => setConnecting(false)} />
      </Suspense>
    )

  if (why?.detail === 'other-window')
    return (
      <Scene>
        <Title className="sc-title">{ELSEWHERE.title}</Title>
        <p className="sc-say" role="status">
          {ELSEWHERE.text}
        </p>
      </Scene>
    )

  if (leaving)
    return (
      <Scene state="not-yet" {...its} onBack={() => setLeaving(false)}>
        <Title className="sc-title">{t`Lost that passkey?`}</Title>
        <p className="sc-say">
          {/* Once the last step may be out there, that could already be false. */}
          {by ? (
            step === 'locking' ? (
              <Trans>{by.name} may still open your address.</Trans>
            ) : (
              <Trans>{by.name} still opens your address.</Trans>
            )
          ) : step === 'locking' ? (
            <Trans>Your old words may still open your address.</Trans>
          ) : (
            <Trans>Your old words still open your address.</Trans>
          )}
        </p>
        <div className="sc-foot">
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
        </div>
      </Scene>
    )

  // Another key controls it, so there's nothing here to finish. If it's one of ours, its passkey opens it.
  if (said.off && brings)
    return (
      <Scene held={<BigAddress of={brings} />}>
        <Title className="sc-title">{said.title}</Title>
        <p className="sc-say" role="status">
          {said.text}
        </p>
        <div className="sc-foot">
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
            {t`Open it with my passkey`} {!busy && <FaceId size={20} />}
          </Button>
          <TextButton
            disabled={!!busy}
            onClick={() => void wallet.startOver().then(() => onUndone('', 'again'))}
          >
            {t`Use another address`}
          </TextButton>
        </div>
      </Scene>
    )

  return (
    <Scene state="not-yet" {...its}>
      <Title className="sc-title">{said.title}</Title>
      {!low && <Steps steps={steps} done={off ? steps.length - 1 : at} stopped />}
      <p className="sc-say" role="status">
        {stuck && said.safe ? said.safe : said.text}
      </p>
      <div className="sc-foot">
        <Wrong>{online ? problem : offline()}</Wrong>
        {low && brings && <CopyButton text={brings} />}
        {again ? (
          <Button busy={!!busy} disabled={!online || !!free} onClick={() => undo('again')}>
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
                  : t`Start again`}{' '}
            {!busy && !free && <FaceId size={20} />}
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
            <div className="flex flex-wrap justify-center gap-x-6 whitespace-nowrap">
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
      </div>
    </Scene>
  )
}

/** Shown once, when the wallet is finished. */
export function Made({ onEnter }: { onEnter: (to?: string) => void }) {
  const { network, owner } = useSaved()
  const { made } = useWallet()
  const cache = useQueryClient()
  // Read while they look at this, so the first money lands the moment they go in.
  const { data: home } = useHome()
  // What was read during the switch still says that the old key is on. Asked again now, and once more when they go in:
  // Stellar's public record can be a moment behind.
  useEffect(() => {
    const again = () => void cache.invalidateQueries({ queryKey: [network, owner, 'home'] })
    again()
    return again
  }, [cache, network, owner])
  const { id } = useSaved()
  const asked = useAsked()
  const still = made?.brought ? made.still : []
  // It was made to have the money at their link, so that goes in first.
  if (!made?.brought && asked?.link.kind === 'take')
    return (
      <Suspense fallback={<Opening />}>
        <IntoNew text={asked.link.text} onDone={() => onEnter()} />
      </Suspense>
    )
  // Something to act on comes before anything to admire.
  if (!still)
    return (
      <Scene state="safe" above={short(owner)} held={<Its owner={owner} />}>
        <Title className="sc-title">{t`Protected. Look at Activity`}</Title>
        <p className="sc-say">
          <Trans>We couldn’t check for new permissions.</Trans>
        </p>
        <div className="sc-foot">
          <Button onClick={() => onEnter('/activity')}>{t`Look at Activity`}</Button>
          <TextButton onClick={() => onEnter()}>{t`Open my wallet`}</TextButton>
        </div>
      </Scene>
    )
  const [one, ...more] = still
  if (one) {
    const coin = home?.coins.find((c) => c.code === one.code)
    const { code } = one
    return (
      <Scene state="safe" above={short(owner)} held={<Its owner={owner} />}>
        <Title className="sc-title">
          {more.length
            ? plural(still.length, { one: '# permission still works', other: '# permissions still work' })
            : one.name && code && one.amount !== undefined
              ? t`${one.name} can still take ${ltr(`${exact(one.amount)} ${code}`)}`
              : canTake(one)}
        </Title>
        {!!more.length && (
          <ul className="wl-stays">
            {still.map((p) => (
              <li key={[p.contract, p.to, p.of, p.item].join()}>{canTake(p)}</li>
            ))}
          </ul>
        )}
        <p className="sc-say">
          <Trans>Didn’t allow this? Move it now.</Trans>
        </p>
        <div className="sc-foot">
          {coin && code ? (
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
          )}
        </div>
      </Scene>
    )
  }
  return (
    <Scene
      state="safe"
      {...(made?.brought ? { above: short(owner), held: <Its owner={owner} /> } : onTop(asked))}
    >
      <Title className="sc-title">
        {made?.brought ? t`Same address. New key.` : t`Your wallet is ready`}
      </Title>
      <p className="sc-say">
        {made?.brought
          ? t`Your old key is off for good. Only you can move this money.`
          : t`Only your passkey can move what’s in it.`}
      </p>
      <div className="sc-foot">
        <Button
          onClick={() => {
            if (asked) openAsk(asked.link)
            onEnter()
          }}
        >
          {asked
            ? asked.link.kind === 'take'
              ? t`See what you were sent`
              : t`Go to the payment`
            : t`Open my wallet`}
        </Button>
      </div>
    </Scene>
  )
}

export function Locked() {
  const { wallet, extension } = useAroundWallet()
  const { busy, problem, ask, say } = usePasskey()
  const network = useNetwork()
  const [at] = useLocation()
  const toWords = useToWords()
  const asked = useAsked()
  const comes = asked && !asked.later
  const who = extension?.who?.says
  // The full tab was opened to type words in. Those don't need the passkey that's behind this page.
  const types = !!extension && at === '/bring'
  useEffect(() => {
    if (types) void wallet.startOver()
  }, [types, wallet])
  return (
    <Scene state="locked" {...(comes && asked.link.kind === 'take' && onTop(asked))}>
      <Title className="sc-title">
        {comes
          ? asked.link.kind === 'take'
            ? t`Unlock to take it`
            : t`Unlock to see the payment`
          : who
            ? t`Unlock to answer ${who}`
            : t`Your money is where you left it`}
      </Title>
      <div className="sc-foot">
        <Wrong>{problem}</Wrong>
        <Button
          busy={busy === 'unlock'}
          disabled={!!busy}
          onClick={() => ask('unlock', () => wallet.unlock())}
        >
          {busy !== 'unlock' && <FaceId size={22} />} {t`Unlock`}
        </Button>
        <div className="sc-pairs">
          <TextButton
            busy={busy === 'open'}
            disabled={!!busy}
            onClick={() =>
              ask('open', async () => {
                const is = await wallet.open(network)
                if (is === 'none') say(t`That passkey has no Stillmine wallet.`)
                if (is === 'unfinished') say(t`That wallet was never finished. Finish it where you started.`)
              })
            }
          >
            {t`Another passkey`}
          </TextButton>
          <TextButton
            disabled={!!busy}
            onClick={() =>
              extension && extension.place !== 'tab' ? toWords() : void wallet.startOver().then(toWords)
            }
          >
            {t`Use backup words`}
          </TextButton>
        </div>
      </div>
    </Scene>
  )
}
