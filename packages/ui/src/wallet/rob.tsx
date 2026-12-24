/**
 * The thief's own page, outside the wallet. Anyone may use the published words, or old words of their own. Everything
 * here is asked of Stellar directly from this browser, so it works with our server gone.
 *
 * The money is the biggest thing on it and stays in one place from page to page. It never moves, because nothing the
 * thief does moves it.
 */
import type { Secret } from '@stillmine/core/bring'
import { readTyped } from '@stillmine/core/bring/words'
import { NETWORKS, ROB_ME, TIME } from '@stillmine/core/config'
import { fromUnits } from '@stillmine/core/money'
import type { Robbed, There, Tried, Try } from '@stillmine/core/rob'
import { short, typedProblem } from '@stillmine/core/words'
import { type CSSProperties, type FormEvent, type ReactNode, useEffect, useState } from 'react'
import { useAround } from '../data.tsx'
import { AlertCircle, LinkExternal, ShieldTick } from '../icons.tsx'
import { Button, Spinner } from '../parts.tsx'
import { useWaited } from './bindings.tsx'
import { Frame, Title } from './frame.tsx'
import { Around, Mark } from './outside.tsx'
import { brief, Fact, Facts, OFFLINE, TextButton, Wrong } from './pieces.tsx'
import { useTyped, WordsField } from './words-field.tsx'

const NAME = 'Try to rob me'
const TRY: Record<Try, string> = {
  send: 'Send all the money away',
  'switch-on': 'Switch the old key on',
  contract: 'Take it through a contract',
}
const ORDER: Try[] = ['send', 'switch-on', 'contract']
const testnet = NETWORKS.testnet
/** Loaded when the page opens, so pressing the button starts at once. */
const thief = () => import('@stillmine/core/rob')

type Now =
  /** `there`: null when Stellar didn't say. */
  | { is: 'ready'; there?: There | null }
  | { is: 'typing' }
  | { is: 'trying'; tried: Tried[]; now?: Try; there?: There | null }
  | { is: 'over'; how: Robbed; typed?: Secret }

/** Always the dark page, so beside a wallet nobody mistakes one for the other. */
export const RobPage = ({ first }: { first?: Now }) => (
  <div data-theme="dark" className="wl-night">
    <Frame>
      <Rob first={first} />
    </Frame>
  </div>
)

/** `first`: open with this already showing. Only the page of states uses it. */
function Rob({ first = { is: 'ready' } }: { first?: Now }) {
  const [now, setNow] = useState<Now>(first)
  const [problem, setProblem] = useState<string>()
  const typing = useTyped()
  const { online } = useAround()

  const go = async (typed?: Secret, known?: There | null) => {
    setProblem(undefined)
    setNow({ is: 'trying', tried: [], there: known })
    try {
      const { robWith } = await thief()
      const how = await robWith(typed ?? { words: ROB_ME.words }, (tried, now, there) =>
        setNow({ is: 'trying', tried, now, there }),
      )
      setNow({ is: 'over', how, typed })
    } catch {
      setProblem('Stellar didn’t answer, so we stopped. Try again.')
      setNow(typed ? { is: 'typing' } : { is: 'ready', there: known })
    }
  }
  const back = () => {
    typing.setText('')
    setProblem(undefined)
    setNow({ is: 'ready' })
  }

  if (now.is === 'trying') return <Trying {...now} />
  if (now.is === 'over')
    return (
      <Over
        how={now.how}
        onBack={back}
        onAgain={() => go(now.typed, now.how.is === 'held' ? now.how : undefined)}
        online={online}
      />
    )
  if (now.is === 'typing') {
    const send = (e?: FormEvent) => {
      e?.preventDefault()
      const typed = readTyped(typing.text, true)
      typing.setLeft(true)
      if (online && (typed.is === 'words' || typed.is === 'secret')) void go(typed)
    }
    const missing = typedProblem(typing.typed)
    return (
      <Around onBack={back}>
        <Title>Try your own old key</Title>
        <p className="wl-say wl-promise">
          Your words never leave this browser and aren’t saved. If the key still works, nothing is sent.
        </p>
        <form onSubmit={send} className="contents" autoComplete="off">
          <WordsField of={typing} wrong={online ? problem : OFFLINE} onEnter={send}>
            <p>For an address you made quantum-safe on the test network.</p>
          </WordsField>
          <div className="wl-foot">
            <Button type="submit" disabled={!!missing || !online}>
              {missing?.button ?? 'Try to rob it'}
            </Button>
          </div>
        </form>
      </Around>
    )
  }
  return (
    <Ready
      first={now.there}
      problem={online ? problem : OFFLINE}
      online={online}
      onRob={(there) => go(undefined, there)}
      onMine={() => {
        setProblem(undefined)
        setNow({ is: 'typing' })
      }}
    />
  )
}

/** The money, at the size Home shows it, and whose it is. */
function Money({ there, children }: { there?: There | null; children?: ReactNode }) {
  const sum = there && `${brief(fromUnits(there.xlm))} XLM`
  const wide = [...(sum ?? '')].reduce(
    (w, c) => w + (/[,. ]/.test(c) ? 0.3 : /[A-Z]/.test(c) ? 0.74 : 0.64),
    0,
  )
  return (
    <div className="wl-loot">
      {sum ? (
        <p className="wl-total" style={{ '--wide': wide } as CSSProperties}>
          {sum}
        </p>
      ) : there === null ? (
        <p className="wl-total wl-none">—</p>
      ) : (
        <p className="wl-total" role="status" aria-label="Reading what’s there">
          <span className="ghost" style={{ width: 220, height: 46 }} />
        </p>
      )}
      <p className="wl-line">{children ?? (there && `In ${short(there.owner)}`)}</p>
    </div>
  )
}

function Ready({
  first,
  problem,
  online,
  onRob,
  onMine,
}: {
  first?: There | null
  problem?: string
  online: boolean
  onRob: (there?: There | null) => void
  onMine: () => void
}) {
  const [there, setThere] = useState(first)
  // Read once when the page opens, again when they ask, and again when they're back online.
  useEffect(() => {
    if (there !== undefined || !online) return
    let here = true
    thief()
      .then((t) => t.target())
      .then(
        (t) => here && setThere(t),
        () => here && setThere(null),
      )
    return () => {
      here = false
    }
  }, [there, online])
  return (
    <Around>
      <Money there={online ? there : (there ?? null)}>
        {there === null && online ? (
          <>
            Stellar didn’t answer.{' '}
            <button type="button" onClick={() => setThere(undefined)}>
              Try again
            </button>
          </>
        ) : undefined}
      </Money>
      <Title>{NAME}</Title>
      <p className="wl-say">
        These twelve words make this wallet’s old key. With an ordinary wallet, they’re all a thief needs.
      </p>
      <p className="wl-given">{ROB_ME.words}</p>
      <div className="wl-foot">
        <Wrong>{problem}</Wrong>
        <Button disabled={!online} onClick={() => onRob(there)}>
          Take the money
        </Button>
        <TextButton onClick={onMine}>Try your own old key</TextButton>
      </div>
    </Around>
  )
}

function Trying({ tried, now, there }: { tried: Tried[]; now?: Try; there?: There | null }) {
  const slow = useWaited(TIME.slow)
  return (
    <Around name={NAME}>
      <Money there={there ?? undefined} />
      <Title>{now ? 'Trying the real old key' : 'Checking the old key'}</Title>
      <p className="wl-say flex items-center gap-2" role="status">
        {/* Nothing is being tried yet, so nothing in the list may look as if it is. */}
        {!now && <Spinner />}
        {slow
          ? 'Taking longer than usual.'
          : now
            ? 'Straight to Stellar, from this browser.'
            : 'First we make sure it’s off.'}
      </p>
      <Tries tried={tried} now={now} />
    </Around>
  )
}

const BUSY = 'TRY_AGAIN_LATER'
const said = ({ what, said }: Tried) =>
  said === BUSY
    ? `Stellar was busy: ${said}`
    : what === 'contract'
      ? `A dry run, not sent. Stellar said: ${said}`
      : `Stellar said: ${said}`

/** Each try with what Stellar really said to it. */
function Tries({ tried, now }: { tried: Tried[]; now?: Try }) {
  return (
    <ul className="wl-tries">
      {ORDER.map((what) => {
        const t = tried.find((x) => x.what === what)
        return (
          <li key={what} data-is={t ? 'done' : now === what ? 'now' : 'later'}>
            <span>{TRY[what]}</span>
            <span>
              {t ? (
                (t.answer === 'refused' && 'Refused') || (t.said === BUSY ? 'No answer' : 'Not clear')
              ) : now === what ? (
                <>
                  <Spinner />
                  <span className="sr-only">Trying</span>
                </>
              ) : null}
            </span>
            {t && <small>{said(t)}</small>}
          </li>
        )
      })}
    </ul>
  )
}

function Over({
  how,
  onBack,
  onAgain,
  online,
}: {
  how: Robbed
  onBack: () => void
  /** The same tries, with the same key. */
  onAgain: () => void
  online: boolean
}) {
  if (how.is === 'key-on')
    return (
      <Around onBack={onBack} name={NAME}>
        <Mark asks>
          <AlertCircle size={26} />
        </Mark>
        <Title className="wl-title !mt-5">This key still works</Title>
        <p className="wl-say">
          So we stopped, and nothing was sent. Anyone who gets this key can take what’s in {short(how.owner)}.
        </p>
        <div className="wl-foot">
          <a href="/app/bring" className="wl-black">
            Make it quantum-safe
          </a>
        </div>
      </Around>
    )
  if (how.is === 'not-opened')
    return (
      <Around onBack={onBack} name={NAME}>
        <Mark asks>
          <AlertCircle size={26} />
        </Mark>
        <Title className="wl-title !mt-5">Not on the test network</Title>
        <p className="wl-say">This page only tries test wallets. Nothing was sent.</p>
        <div className="wl-foot">
          <Button onClick={onBack}>Go back</Button>
        </div>
      </Around>
    )
  const all = how.tried.every((t) => t.answer === 'refused')
  return (
    <Around onBack={onBack} name={NAME}>
      <Money there={how}>
        <span className="wl-safe">
          {all && <ShieldTick size={18} />} Still there, in {short(how.owner)}
        </span>
      </Money>
      <Title>{all ? 'Stellar refused every try' : 'Not every try got a clear answer'}</Title>
      <p className="wl-say">
        {all ? 'It’s the real key, and it moved nothing.' : 'So we can’t call it refused. Try again.'}
      </p>
      <Tries tried={how.tried} />
      <Facts>
        <Fact name="Weight of the old key">
          0<small>0 means off</small>
        </Fact>
      </Facts>
      <div className="wl-foot">
        <Wrong>{!all && !online && OFFLINE}</Wrong>
        {all ? (
          <>
            <a
              href={`${testnet.explorer}/account/${how.owner}`}
              target="_blank"
              rel="noreferrer"
              className="wl-black"
            >
              See the public record <LinkExternal size={20} />
            </a>
            <a href="/app/bring" className="wl-text grid place-items-center">
              Protect my own address
            </a>
          </>
        ) : (
          <Button disabled={!online} onClick={onAgain}>
            Try again
          </Button>
        )}
      </div>
    </Around>
  )
}
