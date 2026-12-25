/**
 * The thief's own page, outside the wallet. Anyone may use the published words, or old words of their own. Everything
 * here is asked of Stellar directly from this browser, so it works with our server gone.
 *
 * The money is the biggest thing on it and stays in one place from page to page. It never moves, because nothing the
 * thief does moves it.
 */

import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import type { Secret } from '@stillmine/core/bring'
import { readTyped } from '@stillmine/core/bring/words'
import { NETWORKS, ROB_ME, TIME } from '@stillmine/core/config'
import { fromUnits } from '@stillmine/core/money'
import type { Robbed, There, Tried, Try } from '@stillmine/core/rob'
import { ltr } from '@stillmine/core/say'
import { short, typedProblem } from '@stillmine/core/words'
import { type CSSProperties, type FormEvent, type ReactNode, useEffect, useState } from 'react'
import { useAround } from '../data.tsx'
import { Blocked, ChevronRight, LinkExternal } from '../icons.tsx'
import { InLanguage } from '../language.tsx'
import { Button, Spinner } from '../parts.tsx'
import { useWaited } from './bindings.tsx'
import { Frame, Title } from './frame.tsx'
import { Around } from './outside.tsx'
import { brief, offline, TextButton, Wrong } from './pieces.tsx'
import { BigAddress, Rest } from './rest.tsx'
import { useTyped, WordsField } from './words-field.tsx'

const name = () => t`Try to rob me`
const TRY: Record<Try, string> = {
  get send() {
    return t`Send it all away`
  },
  get 'switch-on'() {
    return t`Switch it back on`
  },
  get contract() {
    return t`Go through a contract`
  },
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
  <InLanguage>
    <div data-theme="dark" className="wl-night">
      <Frame>
        <Rob first={first} />
      </Frame>
    </div>
  </InLanguage>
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
      setProblem(t`Stellar didn’t answer, so we stopped. Try again.`)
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
        <Title>{t`Try your own old key`}</Title>
        <p className="wl-say wl-promise">
          <Trans>Your words stay in this browser.</Trans>
        </p>
        <form onSubmit={send} className="contents" autoComplete="off">
          <WordsField of={typing} wrong={online ? problem : offline()} onEnter={send}>
            <p>
              <Trans>Only a test address you made quantum-safe.</Trans>
            </p>
          </WordsField>
          <div className="wl-foot">
            <Button type="submit" disabled={!!missing || !online}>
              {missing?.button ?? t`Try to rob it`}
            </Button>
          </div>
        </form>
      </Around>
    )
  }
  return (
    <Ready
      first={now.there}
      problem={online ? problem : offline()}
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
function Money({
  there,
  pull,
  children,
}: {
  there?: There | null
  /** The try that's pulling at it. */
  pull?: number
  children?: ReactNode
}) {
  const sum = there && ltr(`${brief(fromUnits(there.xlm))} XLM`)
  const wide = [...(sum ?? '')].reduce(
    (w, c) => w + (/[,.\s]/.test(c) ? 0.3 : /[A-Z]/.test(c) ? 0.74 : 0.64),
    0,
  )
  return (
    <div className="wl-loot">
      <Rest ring={true} pull={pull} />
      {sum ? (
        <p className="wl-total" style={{ '--wide': wide } as CSSProperties}>
          {sum}
        </p>
      ) : there === null ? (
        <p className="wl-total wl-none">—</p>
      ) : (
        <p className="wl-total" role="status" aria-label={t`Reading what’s there`}>
          <span className="ghost" style={{ width: 220, height: 46 }} />
        </p>
      )}
      <p className="wl-line">{children ?? (there && t`In ${short(there.owner)}`)}</p>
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
            <Trans>Stellar didn’t answer. </Trans>
            <button type="button" onClick={() => setThere(undefined)}>
              <Trans>Try again</Trans>
            </button>
          </>
        ) : undefined}
      </Money>
      <Title>{name()}</Title>
      <p className="wl-say">
        <Trans>This is its real old key. Anyone may use it.</Trans>
      </p>
      <p className="wl-given">{ROB_ME.words}</p>
      <div className="wl-foot">
        <Wrong>{problem}</Wrong>
        <Button disabled={!online} onClick={() => onRob(there)}>
          {t`Take the money`}
        </Button>
        <TextButton onClick={onMine}>{t`Try your own old key`}</TextButton>
      </div>
    </Around>
  )
}

function Trying({ tried, now, there }: { tried: Tried[]; now?: Try; there?: There | null }) {
  const slow = useWaited(TIME.slow)
  return (
    <Around name={name()}>
      <Money there={there ?? undefined} pull={now ? tried.length + 1 : undefined} />
      <Title>{now ? t`Trying the real old key` : t`Checking the old key`}</Title>
      <p className="wl-say flex items-center gap-2" role="status">
        {/* Nothing is being tried yet, so nothing in the list may look as if it is. */}
        {!now && <Spinner />}
        {slow
          ? t`Taking longer than usual.`
          : now
            ? t`Straight to Stellar.`
            : t`First we make sure it’s off.`}
      </p>
      <Tries tried={tried} now={now} />
    </Around>
  )
}

const BUSY = 'TRY_AGAIN_LATER'
/** Each try, and how it ended. */
function Tries({ tried, now }: { tried: Tried[]; now?: Try }) {
  return (
    <ul className="wl-tries">
      {ORDER.map((what) => {
        const said = tried.find((x) => x.what === what)
        return (
          <li key={what} data-is={said ? 'done' : now === what ? 'now' : 'later'}>
            <span>
              {TRY[what]}
              {/* It was never sent for real, so it never looks as if it was. */}
              {what === 'contract' && (
                <small>
                  <Trans>Dry run</Trans>
                </small>
              )}
            </span>
            <span>
              {said ? (
                said.answer === 'refused' ? (
                  <>
                    <Blocked size={22} />
                    <span className="sr-only">
                      <Trans>Refused</Trans>
                    </span>
                  </>
                ) : said.said === BUSY ? (
                  t`No answer`
                ) : (
                  t`Not clear`
                )
              ) : now === what ? (
                <>
                  <Spinner />
                  <span className="sr-only">
                    <Trans>Trying</Trans>
                  </span>
                </>
              ) : null}
            </span>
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
      <Around onBack={onBack} name={name()}>
        <Rest asks>
          <BigAddress of={how.owner} />
        </Rest>
        <Title>{t`This key still works`}</Title>
        <p className="wl-say">
          <Trans>So we stopped. Anyone who gets it can take everything here.</Trans>
        </p>
        <div className="wl-foot">
          <a href="/app/bring" className="wl-black">
            <Trans>Make it quantum-safe</Trans>
          </a>
        </div>
      </Around>
    )
  if (how.is === 'not-opened')
    return (
      <Around onBack={onBack} name={name()}>
        <Rest asks />
        <Title>{t`Not on the test network`}</Title>
        <p className="wl-say">
          <Trans>This page only tries test wallets. Nothing was sent.</Trans>
        </p>
        <div className="wl-foot">
          <Button onClick={onBack}>{t`Go back`}</Button>
        </div>
      </Around>
    )
  const all = how.tried.every((t) => t.answer === 'refused')
  return (
    <Around onBack={onBack}>
      <Money there={how}>
        <span className="wl-safe">
          <Trans>Still there, in {short(how.owner)}</Trans>
        </span>
      </Money>
      <Title>{all ? t`Stellar refused every try` : t`Not every try got a clear answer`}</Title>
      <p className="wl-say">
        {all ? t`The key is real. It’s off.` : t`So we can’t call it refused. Try again.`}
      </p>
      <Tries tried={how.tried} />
      <details className="wl-more">
        <summary>
          <ChevronRight size={16} />
          <Trans>Stellar’s own words</Trans>
        </summary>
        <ul>
          {how.tried.map((one) => (
            <li key={one.what}>
              {TRY[one.what]}: {one.said}
            </li>
          ))}
          <li>
            <Trans>Weight of the old key: 0. That means off.</Trans>
          </li>
        </ul>
      </details>
      <div className="wl-foot">
        <Wrong>{!all && !online && offline()}</Wrong>
        {all ? (
          <>
            <a href="/app/bring" className="wl-black">
              <Trans>Protect my address</Trans>
            </a>
            <a
              href={`${testnet.explorer}/account/${how.owner}`}
              target="_blank"
              rel="noreferrer"
              className="wl-text flex items-center justify-center gap-2"
            >
              <Trans>See the public record</Trans> <LinkExternal size={18} />
            </a>
          </>
        ) : (
          <Button disabled={!online} onClick={onAgain}>
            {t`Try again`}
          </Button>
        )}
      </div>
    </Around>
  )
}
