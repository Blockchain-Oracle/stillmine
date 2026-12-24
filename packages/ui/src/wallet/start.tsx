/** From nothing to a quantum-safe wallet, on one page whose words change. */
import { NETWORKS, TIME, USDC } from '@stillmine/core/config'
import { ELSEWHERE, short, stopped, stoppedBringing } from '@stillmine/core/words'
import { lazy, Suspense, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../data.tsx'
import { AlertCircle, FaceId, Lock, ShieldTick, Wallet } from '../icons.tsx'
import { Button } from '../parts.tsx'
import { useAroundWallet, useHome, useNetwork, useNow, useSaved, useWallet } from './bindings.tsx'
import { Title } from './frame.tsx'
import { ROB, useAsked } from './link.ts'
import { Around, canTake, Mark, usePasskey } from './outside.tsx'
import { CopyButton, Fact, Facts, Logo, OFFLINE, Step, type StepIs, TextButton, Wrong } from './pieces.tsx'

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
        <Mark>
          <FaceId size={26} />
        </Mark>
        <Title className="wl-title !mt-5">Once more, to be sure</Title>
        <p className="wl-say">
          {brings
            ? 'Until you save backup words, this passkey is the only key to your address. Your old words stop working.'
            : 'Until you save backup words, this passkey is the only key to your wallet.'}
        </p>
        <div className="wl-foot">
          <Wrong>{problem}</Wrong>
          <Button busy={!!busy} onClick={() => ask('make', () => wallet.confirmKey())}>
            Check my passkey {!busy && <FaceId size={20} />}
          </Button>
          <TextButton
            disabled={!!busy}
            onClick={() => {
              say(undefined)
              void wallet.startOver()
            }}
          >
            Start again
          </TextButton>
        </div>
      </Around>
    )
  if (phase === 'making') return <Making />
  if (phase === 'stopped' && waits)
    return (
      <Suspense>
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
        <Mark>
          <Wallet size={26} />
        </Mark>
        <Title className="wl-title !mt-5">Your old key still works</Title>
        <p className="wl-say">
          Stillmine is off your address, and your old words open it as before. Anything already ended stays
          ended.
        </p>
        <Facts>
          <Fact name="Your address" whole={undone}>
            {short(undone)}
          </Fact>
        </Facts>
        <div className="wl-foot">
          <Button onClick={() => setUndone(undefined)}>Done</Button>
        </div>
      </Around>
    )
  if (at === '/bring')
    return (
      <Suspense>
        <Bring onBack={() => go('/')} onCreate={() => go('/')} />
      </Suspense>
    )

  return (
    <Around onBack={adding ? () => void wallet.back() : before && (() => void wallet.lock())}>
      <span className="wl-pair" aria-hidden="true">
        <Logo id="native" code="XLM" />
        <Logo id={USDC[network]} code="USDC" />
      </span>
      <Title className="wl-hello">Keep your Stellar address. Make it quantum-safe.</Title>
      <div className="wl-foot !mt-0">
        <Wrong>{problem}</Wrong>
        <Button disabled={!!busy || never} onClick={() => go('/bring')}>
          Use my Stellar address
        </Button>
        <Button
          quiet
          busy={busy === 'make'}
          disabled={!!busy || never}
          onClick={() =>
            ask('make', () => wallet.create(network)).then((why) => setNever(why === 'unsupported'))
          }
        >
          Create a new wallet {busy !== 'make' && <FaceId size={20} />}
        </Button>
        <TextButton
          busy={busy === 'open'}
          disabled={!!busy}
          onClick={() =>
            ask('open', async () => {
              const is = await wallet.open(network)
              if (is === 'none') say('That passkey has no Stillmine wallet.')
              if (is === 'unfinished')
                say(
                  'That wallet was never finished. Finish it where you started, or bring your address in again.',
                )
            })
          }
        >
          Open my Stillmine wallet {busy !== 'open' && <FaceId size={18} />}
        </TextButton>
        <TextButton disabled={!!busy || never} onClick={() => go('/bring')}>
          Use my backup words
        </TextButton>
      </div>
    </Around>
  )
}

/** The real steps, for as far as they got. */
function Steps({ is, all }: { is: StepIs; all?: boolean }) {
  const { step, brings } = useWallet()
  const order = brings ? BROUGHT : NEW
  // A new wallet's guard and its lock are one step to look at. They take a few seconds together.
  const seen = !brings && (step === 'locking' || step === 'done') ? 'protecting' : (step ?? '')
  const now = all ? order.length : step === 'done' ? order.length - 1 : Math.max(0, order.indexOf(seen))
  // What it's called while it happens, and once it has.
  const names = brings
    ? [
        ['Ending old permissions', 'Old permissions ended'],
        ['Adding your new key', 'New key added'],
        ['Switching off your old key', 'Old key switched off'],
      ]
    : [
        ['Making your Stellar address', 'Your Stellar address'],
        ['Making it quantum-safe', 'Quantum-safe'],
      ]
  return (
    <ol className="wl-steps">
      <Step is="done">Your passkey works</Step>
      {names.map(([doing = '', done = ''], i) => (
        <Step key={doing} is={i < now ? 'done' : i === now ? is : 'later'}>
          {i < now ? done : doing}
        </Step>
      ))}
    </ol>
  )
}

function Making() {
  const { since, brings } = useWallet()
  const { online } = useAround()
  const now = useNow()
  const slow = since && now - since > (brings ? TIME.bringing : TIME.making)
  return (
    <Around>
      <Mark>
        <Wallet size={26} />
      </Mark>
      <Title className="wl-title !mt-5">{brings ? 'Protecting your address' : 'Making your wallet'}</Title>
      <p className="wl-say" role="status">
        {!online
          ? 'You’re offline. It carries on when you’re back.'
          : slow
            ? 'Taking longer than usual. If it closes, you carry on from here.'
            : brings
              ? 'This takes about a minute. If it closes, you carry on from here.'
              : 'This takes about 15 seconds.'}
      </p>
      <Steps is="now" />
    </Around>
  )
}

const clock = (at: number) => new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })

/** `next`: whether to say it's undone, or go straight to typing the words again. */
function Stopped({ onUndone }: { onUndone: (owner: string, next: 'show' | 'again') => void }) {
  const { wallet } = useAroundWallet()
  const { stopped: why, brings, ends, step } = useWallet()
  const { busy, problem, ask, say } = usePasskey()
  /** The passkey didn't answer, so there has to be a way on without it. */
  const [stuck, setStuck] = useState(false)
  /** Too late to undo: Stellar already shows the old key as off. */
  const [off, setOff] = useState(false)
  const [leaving, setLeaving] = useState(false)
  // It has to turn back on by itself when the time comes.
  const now = useNow()
  const sent =
    !!ends && ends > now && `Something we sent can still arrive. Wait until ${clock(ends + 60_000)}`
  const { online } = useAround()
  const said = off
    ? { text: 'Your old key is already off. Carry on to finish.' }
    : brings
      ? stoppedBringing(why, step)
      : { text: stopped(why) }
  const again = 'again' in said && said.again
  const low = 'short' in said && said.short

  const undo = (next: 'show' | 'again') => {
    // Known already, so nobody is asked for a fingerprint first.
    if (sent)
      return say(
        `Something we sent can still arrive. ${next === 'again' ? 'Start again' : 'Undo works'} after ${clock((ends ?? 0) + 60_000)}.`,
      )
    void ask('undo', async () => {
      const owner = brings ?? ''
      const how = await wallet.undo()
      if (how === 'undone') onUndone(owner, next)
      if (how === 'off') {
        // Off, and not by us: there's nothing here to finish. Its passkey opens it from the first page.
        if (again) return void wallet.startOver().then(() => onUndone('', 'show'))
        setOff(true)
      }
      if (how === 'too-early') say('Something we sent can still arrive. Try again in a minute.')
    }).then((p) => setStuck(!!p))
  }

  if (why?.detail === 'other-window')
    return (
      <Around>
        <Mark>
          <Wallet size={26} />
        </Mark>
        <Title className="wl-title !mt-5">{ELSEWHERE.title}</Title>
        <p className="wl-say" role="status">
          {ELSEWHERE.text}
        </p>
      </Around>
    )

  if (leaving)
    return (
      <Around onBack={() => setLeaving(false)}>
        <Title>Start again without it?</Title>
        <p className="wl-say">
          Your old words open your address until the last step is done. Type them again and Stillmine makes a
          new passkey.
        </p>
        <div className="wl-foot">
          <Wrong>
            {sent && `${sent}, and look for the passkey called “Stillmine …${brings?.slice(-4)}”.`}
          </Wrong>
          <Button
            disabled={!!sent}
            onClick={() => {
              void wallet.startOver()
              onUndone('', 'again')
            }}
          >
            Type my words again
          </Button>
        </div>
      </Around>
    )

  return (
    <Around>
      <Mark asks>
        <AlertCircle size={26} />
      </Mark>
      <Title className="wl-title !mt-5">{off ? 'Nearly done' : 'It stopped halfway'}</Title>
      <p className="wl-say" role="status">
        {said.text}
      </p>
      {low && brings ? (
        <Facts>
          <Fact name="Your address" whole={brings}>
            {short(brings)}
          </Fact>
        </Facts>
      ) : (
        <Steps is="stopped" all={off} />
      )}
      <div className="wl-foot">
        <Wrong>{online ? problem : OFFLINE}</Wrong>
        {low && brings && <CopyButton text={brings} />}
        {again ? (
          <Button busy={!!busy} disabled={!online} onClick={() => undo('again')}>
            Start again {!busy && <FaceId size={20} />}
          </Button>
        ) : (
          <Button
            quiet={low}
            busy={busy === 'carry-on'}
            disabled={!!busy || !online}
            onClick={() => ask('carry-on', () => wallet.carryOn()).then((p) => setStuck(!!p))}
          >
            Carry on {busy !== 'carry-on' && <FaceId size={20} />}
          </Button>
        )}
        {brings ? (
          ((!again && !off) || stuck) && (
            <div className="flex justify-center gap-6 whitespace-nowrap">
              {!again && !off && (
                <TextButton busy={busy === 'undo'} disabled={!!busy || !online} onClick={() => undo('show')}>
                  Undo it
                </TextButton>
              )}
              {stuck && (
                <TextButton disabled={!!busy} onClick={() => setLeaving(true)}>
                  I don’t have that passkey
                </TextButton>
              )}
            </div>
          )
        ) : (
          <TextButton disabled={!!busy} onClick={() => void wallet.startOver()}>
            Start again
          </TextButton>
        )}
      </div>
    </Around>
  )
}

/** Shown once, when the wallet is finished. */
export function Made({ onEnter }: { onEnter: () => void }) {
  const test = NETWORKS[useNetwork()].friendbot
  const { owner } = useSaved()
  const { made } = useWallet()
  // Read while they look at this, so the first money lands the moment they go in.
  useHome()
  const still = made?.brought ? made.still : []
  // Something to act on comes before anything to admire.
  const check = !still
    ? 'Your address is protected, but we couldn’t check one last time for new permissions. Look through Activity for anything you don’t know.'
    : still.length &&
      `Your address is protected, but ${still.length === 1 ? 'a permission' : `${still.length} permissions`} given in the last moment still ${still.length === 1 ? 'works' : 'work'}. ${still.map(canTake).join('. ')}. Move that coin to another address if you didn’t do this.`
  return (
    <Around>
      <Mark asks={!!check}>{check ? <AlertCircle size={26} /> : <ShieldTick size={26} />}</Mark>
      <Title className="wl-title !mt-5">
        {check
          ? 'One thing to check'
          : made?.brought
            ? 'Protected. Same address.'
            : 'Your wallet is quantum-safe'}
      </Title>
      {check ? (
        <p className="wl-note">{check}</p>
      ) : (
        <p className="wl-say">
          {made?.brought
            ? 'Your old key is off. Until you save backup words, this passkey is the only key.'
            : 'Only your passkey can move this money.'}
        </p>
      )}
      <Facts>
        <Fact name="Your address" whole={owner}>
          {short(owner)}
        </Fact>
      </Facts>
      <div className="wl-foot">
        <Button onClick={onEnter}>Open my wallet</Button>
        {made?.brought && !check && test && (
          <a href={ROB} target="_blank" rel="noreferrer" className="wl-text grid place-items-center">
            See a thief try the old key
          </a>
        )}
      </div>
    </Around>
  )
}

export function Locked() {
  const { wallet } = useAroundWallet()
  const { busy, problem, ask } = usePasskey()
  const asked = useAsked()
  return (
    <Around>
      <Mark>
        <Lock size={26} />
      </Mark>
      <Title className="wl-title !mt-5">Stillmine is locked</Title>
      <p className="wl-say">
        {asked ? 'Unlock to see the payment you opened.' : 'Your money is where you left it.'}
      </p>
      <div className="wl-foot">
        <Wrong>{problem}</Wrong>
        <Button busy={!!busy} onClick={() => ask('unlock', () => wallet.unlock())}>
          Unlock {!busy && <FaceId size={20} />}
        </Button>
        <TextButton disabled={!!busy} onClick={() => void wallet.startOver()}>
          Use another passkey
        </TextButton>
      </div>
    </Around>
  )
}
