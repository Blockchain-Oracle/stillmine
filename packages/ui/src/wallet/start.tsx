/** From nothing to a quantum-safe wallet, on one page whose words change. */

import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { NETWORKS, TIME } from '@stillmine/core/config'
import { time } from '@stillmine/core/read/view'
import { ltr } from '@stillmine/core/say'
import { ELSEWHERE, type Stopped as Said, stopped, stoppedBringing } from '@stillmine/core/words'
import { lazy, Suspense, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../data.tsx'
import { FaceId } from '../icons.tsx'
import { Button } from '../parts.tsx'
import { useAroundWallet, useHome, useNetwork, useNow, useSaved, useWallet } from './bindings.tsx'
import { writeDraft } from './draft.ts'
import { Opening, Title } from './frame.tsx'
import { ROB, useAsked } from './link.ts'
import { Around, canTake, usePasskey } from './outside.tsx'
import { CopyButton, exact, Letter, Logo, offline, TextButton, Whole, Wrong } from './pieces.tsx'
import { BigAddress, Pile, Rest } from './rest.tsx'

const Bring = lazy(() => import('./bring.tsx'))
const Deposit = lazy(() => import('./deposit.tsx'))

/** Which step of the list is happening, for a new wallet and for an address they already had. */
const NEW = ['opening', 'protecting']
const BROUGHT = ['cleaning', 'protecting', 'locking']

export function Start() {
  const { wallet } = useAroundWallet()
  const { phase, wallet: before, brings, waits, network, adding } = useWallet()
  const { busy, problem, ask, say } = usePasskey()
  const [at, go] = useLocation()
  const [undone, setUndone] = useState<string>()
  /** This browser can't make passkeys, so nothing that needs one is offered. */
  const [never, setNever] = useState(false)

  if (phase === 'checking-key')
    return (
      <Around>
        <Rest ring={{ parts: brings ? 4 : 3, done: 0, now: true }} />
        <Title>{t`Check your new passkey`}</Title>
        <p className="wl-say">
          {brings
            ? t`This passkey becomes the only key. Your old words stop working.`
            : t`This passkey is the only key to your wallet.`}
        </p>
        <div className="wl-foot">
          <Wrong>{problem}</Wrong>
          <Button busy={!!busy} onClick={() => ask('make', () => wallet.confirmKey())}>
            {t`Check my passkey`} {!busy && <FaceId size={20} />}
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
      </Around>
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
          go(next === 'show' ? '/' : '/bring')
        }}
      />
    )
  if (undone)
    return (
      <Around>
        <Rest>
          <BigAddress of={undone} />
        </Rest>
        <Title>{t`Your old key still works`}</Title>
        <p className="wl-say">
          <Trans>We undid it. Anything already ended stays ended.</Trans>
        </p>
        <div className="wl-foot">
          <Button onClick={() => setUndone(undefined)}>{t`Done`}</Button>
        </div>
      </Around>
    )
  if (at === '/bring')
    return (
      <Suspense fallback={<Opening back="/" />}>
        <Bring onBack={() => go('/')} onCreate={() => go('/')} />
      </Suspense>
    )

  return (
    <Around onBack={adding ? () => void wallet.back() : before && (() => void wallet.lock())}>
      <Pile />
      <Title className="wl-hello">{t`Keep your Stellar address. Make it quantum-safe.`}</Title>
      <div className="wl-foot">
        <Wrong>{problem}</Wrong>
        <Button disabled={!!busy || never} onClick={() => go('/bring')}>
          {t`Use my Stellar address`}
        </Button>
        <Button
          quiet
          busy={busy === 'make'}
          disabled={!!busy || never}
          onClick={() =>
            ask('make', () => wallet.create(network)).then((why) => setNever(why === 'unsupported'))
          }
        >
          {t`Create a new wallet`} {busy !== 'make' && <FaceId size={20} />}
        </Button>
        <div className="wl-pairs">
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
            <TextButton disabled={!!busy} onClick={() => go('/bring', { state: 'backup' })}>
              {t`Use backup words`}
            </TextButton>
          )}
        </div>
      </div>
    </Around>
  )
}

/** The real steps, for as far as they got: the ring's parts, and the words for the one it's on. */
function useSteps() {
  const { step, brings } = useWallet()
  const order = brings ? BROUGHT : NEW
  // A new wallet's guard and its lock are one step to look at. They take a few seconds together.
  const seen = !brings && (step === 'locking' || step === 'done') ? 'protecting' : (step ?? '')
  const at = step === 'done' ? order.length - 1 : Math.max(0, order.indexOf(seen))
  const names = brings
    ? [t`Ending old permissions`, t`Adding your new key`, t`Switching off your old key`]
    : [t`Making your Stellar address`, t`Making it quantum-safe`]
  // The passkey is the first part, and it's already there.
  return { ring: { parts: order.length + 1, done: at + 1 }, now: names[at] ?? '' }
}

function Making() {
  const { since, brings } = useWallet()
  const { online } = useAround()
  const { ring, now: doing } = useSteps()
  const now = useNow()
  const slow = since && now - since > (brings ? TIME.bringing : TIME.making)
  return (
    <Around>
      <Rest ring={{ ...ring, now: online }} />
      <Title>{brings ? t`Protecting your address` : t`Making your wallet`}</Title>
      <p className="wl-say" role="status">
        {online ? `${doing}.` : t`You’re offline. It carries on when you’re back.`}
      </p>
      <p className="wl-quietly">
        {slow
          ? t`Taking longer than usual. If it closes, you carry on from here.`
          : brings
            ? t`About a minute. If it closes, you carry on from here.`
            : t`About 20 seconds.`}
      </p>
    </Around>
  )
}

/** `next`: whether to say it's undone, or go straight to typing the words again. */
function Stopped({ onUndone }: { onUndone: (owner: string, next: 'show' | 'again') => void }) {
  const { wallet } = useAroundWallet()
  const { stopped: why, brings, ends, step } = useWallet()
  const { ring } = useSteps()
  const { busy, problem, ask, say } = usePasskey()
  /** The passkey didn't answer, so there has to be a way on without it. */
  const [stuck, setStuck] = useState(false)
  /** Too late to undo: Stellar already shows the old key as off. */
  const [off, setOff] = useState(false)
  const [leaving, setLeaving] = useState(false)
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
      ? stoppedBringing(why, step)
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

  if (why?.detail === 'other-window')
    return (
      <Around>
        <Rest />
        <Title>{ELSEWHERE.title}</Title>
        <p className="wl-say" role="status">
          {ELSEWHERE.text}
        </p>
      </Around>
    )

  if (leaving)
    return (
      <Around onBack={() => setLeaving(false)}>
        <Rest asks>{brings && <BigAddress of={brings} />}</Rest>
        <Title>{t`Lost that passkey?`}</Title>
        <p className="wl-say">
          {/* Once the last step may be out there, that could already be false. */}
          {step === 'locking' ? (
            <Trans>Your old words may still open your address.</Trans>
          ) : (
            <Trans>Your old words still open your address.</Trans>
          )}
        </p>
        <div className="wl-foot">
          <Button
            disabled={!!free}
            onClick={() => {
              void wallet.startOver()
              onUndone('', 'again')
            }}
          >
            {free ? t`Type my words after ${free}` : t`Type my words again`}
          </Button>
        </div>
      </Around>
    )

  // Another key controls it, so there's nothing here to finish. If it's one of ours, its passkey opens it.
  if (said.off && brings)
    return (
      <Around>
        <Rest asks>
          <BigAddress of={brings} />
        </Rest>
        <Title>{said.title}</Title>
        <p className="wl-say" role="status">
          {said.text}
        </p>
        <div className="wl-foot">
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
      </Around>
    )

  return (
    <Around>
      {low && brings ? (
        <Rest asks>
          <BigAddress of={brings} />
        </Rest>
      ) : (
        <Rest asks ring={{ ...ring, ...(off && { done: ring.parts - 1 }) }} />
      )}
      <Title>{said.title}</Title>
      <p className="wl-say" role="status">
        {stuck && said.safe ? said.safe : said.text}
      </p>
      <div className="wl-foot">
        <Wrong>{online ? problem : offline()}</Wrong>
        {low && brings && <CopyButton text={brings} />}
        {again ? (
          <Button busy={!!busy} disabled={!online || !!free} onClick={() => undo('again')}>
            {sure
              ? free
                ? t`Type my words after ${free}`
                : t`Type my words again`
              : free
                ? t`Start again after ${free}`
                : t`Start again`}{' '}
            {!busy && !free && <FaceId size={20} />}
          </Button>
        ) : (
          <Button
            quiet={low}
            busy={busy === 'carry-on'}
            disabled={!!busy || !online || tomorrow}
            onClick={() => ask('carry-on', () => wallet.carryOn()).then((p) => setStuck(!!p))}
          >
            {tomorrow ? t`Carry on tomorrow` : t`Carry on`}{' '}
            {busy !== 'carry-on' && !tomorrow && <FaceId size={20} />}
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
    </Around>
  )
}

/** Shown once, when the wallet is finished. */
export function Made({ onEnter }: { onEnter: (to?: string) => void }) {
  const test = NETWORKS[useNetwork()].friendbot
  const { owner } = useSaved()
  const { made } = useWallet()
  // Read while they look at this, so the first money lands the moment they go in.
  const { data: home } = useHome()
  const { id } = useSaved()
  const still = made?.brought ? made.still : []
  // Something to act on comes before anything to admire.
  if (!still)
    return (
      <Around>
        <Rest asks ring={true} />
        <Title>{t`Protected. Look at Activity`}</Title>
        <p className="wl-say">
          <Trans>We couldn’t check for new permissions.</Trans>
        </p>
        <div className="wl-foot">
          <Button onClick={() => onEnter('/activity')}>{t`Look at Activity`}</Button>
          <TextButton onClick={() => onEnter()}>{t`Open my wallet`}</TextButton>
        </div>
      </Around>
    )
  const [one, ...more] = still
  if (one) {
    const coin = home?.coins.find((c) => c.code === one.code)
    const { code } = one
    return (
      <Around>
        <Rest asks>{coin ? <Logo id={coin.id} code={coin.code} /> : code && <Letter of={code} />}</Rest>
        <Title>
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
        <p className="wl-say">
          <Trans>Didn’t allow this? Move it now.</Trans>
        </p>
        <div className="wl-foot">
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
      </Around>
    )
  }
  return (
    <Around>
      <Rest ring={true} />
      <Title>{made?.brought ? t`Same address. New key.` : t`Your wallet is quantum-safe`}</Title>
      <p className="wl-say">
        {made?.brought
          ? t`It’s quantum-safe. The old key is off for good.`
          : t`Only your passkey can move this money.`}
      </p>
      <Whole of={owner} />
      <div className="wl-foot">
        <Button onClick={() => onEnter()}>{t`Open my wallet`}</Button>
        {made?.brought && test && (
          <a href={ROB} target="_blank" rel="noreferrer" className="wl-text grid place-items-center">
            <Trans>See a thief try the old key</Trans>
          </a>
        )}
      </div>
    </Around>
  )
}

export function Locked() {
  const { wallet } = useAroundWallet()
  const { busy, problem, ask, say } = usePasskey()
  const network = useNetwork()
  const [, go] = useLocation()
  const asked = useAsked()
  return (
    <Around>
      <Rest ring={true} />
      <Title>{asked ? t`Unlock to see the payment` : t`Your money is where you left it`}</Title>
      <div className="wl-foot">
        <Wrong>{problem}</Wrong>
        <Button
          busy={busy === 'unlock'}
          disabled={!!busy}
          onClick={() => ask('unlock', () => wallet.unlock())}
        >
          {t`Unlock`} {busy !== 'unlock' && <FaceId size={20} />}
        </Button>
        <div className="wl-pairs">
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
            onClick={() => void wallet.startOver().then(() => go('/bring', { state: 'backup' }))}
          >
            {t`Use backup words`}
          </TextButton>
        </div>
      </div>
    </Around>
  )
}
