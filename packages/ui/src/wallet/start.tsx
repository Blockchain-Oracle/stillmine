/** From nothing to a quantum-safe wallet, on one page whose words change. */
import { FIRST_NETWORK, NETWORKS, TIME, USDC } from '@stillmine/core/config'
import { PasskeyError } from '@stillmine/core/keys/passkey'
import { passkeyProblem, short, stopped } from '@stillmine/core/words'
import { type ReactNode, useState } from 'react'
import { AlertCircle, ArrowLeft, FaceId, Lock, ShieldTick, Wallet } from '../icons.tsx'
import { Button } from '../parts.tsx'
import { useAroundWallet, useHome, useNow, useSaved, useWallet } from './bindings.tsx'
import { Title } from './frame.tsx'
import { Fact, Facts, Logo, Step, type StepIs, TextButton, Wrong } from './pieces.tsx'

type Asked = Parameters<typeof passkeyProblem>[1]

/** Runs something that asks for the passkey, and says what went wrong in its own words. */
function usePasskey() {
  /** What was pressed, so the button that was pressed is the one that waits. */
  const [busy, setBusy] = useState<Asked>()
  const [problem, setProblem] = useState<string>()
  const ask = async (asked: Asked, work: () => Promise<unknown>) => {
    setBusy(asked)
    setProblem(undefined)
    try {
      await work()
    } catch (e) {
      setProblem(
        e instanceof PasskeyError ? passkeyProblem(e.problem, asked) : 'Couldn’t reach Stellar. Try again.',
      )
    }
    setBusy(undefined)
  }
  return { busy, problem, ask, say: setProblem }
}

const Around = ({ onBack, children }: { onBack?: () => void; children: ReactNode }) => (
  <main className="wl-page">
    <header className="wl-head">
      {onBack ? (
        <button type="button" onClick={onBack} aria-label="Back" className="wl-back">
          <ArrowLeft size={24} />
        </button>
      ) : (
        <span className="font-semibold">Stillmine</span>
      )}
      {NETWORKS[FIRST_NETWORK].friendbot && <span className="wl-net">Test money</span>}
    </header>
    {children}
  </main>
)
const Mark = ({ asks, children }: { asks?: boolean; children: ReactNode }) => (
  <span className="wl-badge mt-10" data-asks={asks || undefined}>
    {children}
  </span>
)

export function Start() {
  const { wallet } = useAroundWallet()
  const { phase, step, since, stopped: why, wallet: before } = useWallet()
  const { busy, problem, ask, say } = usePasskey()
  const now = useNow()
  const last = step === 'protecting' || step === 'done'
  const over = () => {
    say(undefined)
    void wallet.startOver()
  }

  if (phase === 'checking-key')
    return (
      <Around>
        <Mark>
          <FaceId size={26} />
        </Mark>
        <Title className="wl-title !mt-5">Once more, to be sure</Title>
        <p className="wl-say">
          Your passkey is the only key to this wallet. If it’s deleted, nobody can open it, so we check it
          works before any money goes in.
        </p>
        <div className="wl-foot">
          <Wrong>{problem}</Wrong>
          <Button busy={!!busy} onClick={() => ask('make', () => wallet.confirmKey())}>
            Check my passkey {!busy && <FaceId size={20} />}
          </Button>
          <TextButton disabled={!!busy} onClick={over}>
            Start again
          </TextButton>
        </div>
      </Around>
    )

  if (phase === 'making' || phase === 'stopped') {
    const is: StepIs = phase === 'making' ? 'now' : 'stopped'
    return (
      <Around>
        <Mark asks={phase === 'stopped'}>
          {phase === 'stopped' ? <AlertCircle size={26} /> : <Wallet size={26} />}
        </Mark>
        <Title className="wl-title !mt-5">
          {phase === 'stopped' ? 'It stopped halfway' : 'Making your wallet'}
        </Title>
        <p className="wl-say" role="status">
          {phase === 'stopped'
            ? stopped(why?.code)
            : since && now - since > TIME.making
              ? 'Taking longer than usual. Keep this open.'
              : 'This takes about 15 seconds.'}
        </p>
        <ol className="wl-steps">
          <Step is="done">Your passkey works</Step>
          <Step is={last ? 'done' : is}>Your Stellar address</Step>
          <Step is={last ? is : 'later'}>Making it quantum-safe</Step>
        </ol>
        {phase === 'stopped' && (
          <div className="wl-foot">
            <Wrong>{problem}</Wrong>
            <Button busy={!!busy} onClick={() => ask('carry-on', () => wallet.carryOn())}>
              Carry on {!busy && <FaceId size={20} />}
            </Button>
            <TextButton disabled={!!busy} onClick={over}>
              Start again
            </TextButton>
          </div>
        )}
      </Around>
    )
  }

  return (
    <Around onBack={before && (() => void wallet.lock())}>
      <span className="wl-pair" aria-hidden="true">
        <Logo id="native" code="XLM" />
        <Logo id={USDC[FIRST_NETWORK]} code="USDC" />
      </span>
      <Title className="wl-hello">Keep your Stellar address. Make it quantum-safe.</Title>
      <div className="wl-foot !mt-0">
        <Wrong>{problem}</Wrong>
        <Button
          busy={busy === 'make'}
          disabled={!!busy}
          onClick={() => ask('make', () => wallet.create(FIRST_NETWORK))}
        >
          Create a wallet {busy !== 'make' && <FaceId size={20} />}
        </Button>
        <TextButton
          busy={busy === 'open'}
          disabled={!!busy}
          onClick={() =>
            ask('open', async () => {
              if (!(await wallet.open(FIRST_NETWORK)))
                say('That passkey has no Stillmine wallet. Try another one, or create a wallet.')
            })
          }
        >
          Open my Stillmine wallet
        </TextButton>
      </div>
    </Around>
  )
}

/** Shown once, when the wallet is finished. */
export function Made({ onEnter }: { onEnter: () => void }) {
  const { owner } = useSaved()
  // Read while they look at this, so the first money lands the moment they go in.
  useHome()
  return (
    <Around>
      <Mark>
        <ShieldTick size={26} />
      </Mark>
      <Title className="wl-title !mt-5">Your wallet is quantum-safe</Title>
      <p className="wl-say">Only your passkey can move this money.</p>
      <Facts>
        <Fact name="Your address" whole={owner}>
          {short(owner)}
        </Fact>
      </Facts>
      <div className="wl-foot">
        <Button onClick={onEnter}>Open my wallet</Button>
      </div>
    </Around>
  )
}

export function Locked() {
  const { wallet } = useAroundWallet()
  const { busy, problem, ask } = usePasskey()
  return (
    <Around>
      <Mark>
        <Lock size={26} />
      </Mark>
      <Title className="wl-title !mt-5">Stillmine is locked</Title>
      <p className="wl-say">Your money is where you left it.</p>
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
