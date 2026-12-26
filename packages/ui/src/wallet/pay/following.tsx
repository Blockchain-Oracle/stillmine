/** A payment from its approval to its end, on a page of its own. The number stays, and what's under it is always true. */

import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { minuteOf, TIME } from '@stillmine/core/config'
import {
  type Action,
  isRunning,
  type Look,
  look,
  needsLastLook,
  TODAY,
  type Way,
  wayOn,
  whyFailed,
} from '@stillmine/core/flow'
import { PasskeyError } from '@stillmine/core/keys/passkey'
import { fromUnits } from '@stillmine/core/money'
import { ltr } from '@stillmine/core/say'
import { WouldFail } from '@stillmine/core/wallet'
import { fixOf, ON_ITS_WAY, passkeyProblem, twoSteps, WHY, whyOf } from '@stillmine/core/words'
import { useEffect, useRef, useState } from 'react'
import { Redirect, useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { Check, ChevronRight } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useNameOf, useNow, useSaved, useWallet } from '../bindings.tsx'
import { withMemo, writeWho } from '../draft.ts'
import { Title, useBack, useWhileHere } from '../frame.tsx'
import { itemPath } from '../items.tsx'
import { tap } from '../landing.ts'
import { exact, Fact, Facts, fullDate, recordOf, sum, TextButton, Wrong } from '../pieces.tsx'
import { useStands } from '../protection/own.tsx'
import { Cross, Scene, type Step, Steps } from '../scene.tsx'
import { JustMade } from './bylink.tsx'
import { useWorth } from './payee.ts'
import { Held } from './top.tsx'

/** While nothing is wrong, it says what's being made. */
const MAKING: readonly Look[] = ['handing', 'waiting', 'confirming', 'slow']

/** The real steps, and how many of them are over. Nothing counts as sent before Stellar has it. */
function stepsOf(a: Action): { steps: Step[]; done: number } {
  const over = a.state === 'done'
  const approve = { name: t`Approve`, ms: 400 }
  if (a.job.link)
    return {
      steps: [approve, { name: t`Set the money aside`, ms: 1_500 }, { name: t`Confirm`, ms: 6_000 }],
      done: a.sent ? 2 : 1,
    }
  if (!a.job.onward)
    return {
      steps: [approve, { name: t`Send`, ms: 1_500 }, { name: t`Confirm`, ms: 6_000 }],
      done: over ? 3 : a.sent ? 2 : 1,
    }
  const left = over || a.state === 'halfway'
  return {
    steps: [
      approve,
      { name: t`Take it out of your wallet`, ms: 7_000 },
      { name: a.way === 'back' ? t`Bring it back` : t`Hand it to them`, ms: 7_000 },
    ],
    done: over ? 3 : left ? 2 : 1,
  }
}

export function Following({ id }: { id: string }) {
  const { wallet } = useAroundWallet()
  const { actions } = useWallet()
  const a = actions.find((x) => x.id === id)
  // After a reload, what this device saved takes a moment longer than the page.
  const [looked, setLooked] = useState(false)
  useEffect(() => void wallet.catchUp().then(() => setLooked(true)), [wallet])
  if (a?.job.link && a.state === 'done') return <JustMade of={a} />
  return a ? <Follow a={a} /> : looked ? <Redirect to="/" replace /> : null
}

function Follow({ a }: { a: Action }) {
  const { wallet } = useAroundWallet()
  const { id: mine } = useSaved()
  const here = useWhileHere()
  const [, go] = useLocation()
  const who = useNameOf(a.what.to)
  const now = useNow(500)
  const { online } = useAround()
  const stands = useStands()
  const worth = useWorth()
  const [busy, setBusy] = useState<Way | 'again'>()
  const [problem, setProblem] = useState<string>()
  /** To where they opened it from. After paying, that's Home. */
  const close = useBack()

  const { what } = a
  const link = what.kind === 'send' && a.job.link
  const seen = look(a, now, online)
  const over = a.state === 'done'
  const was = useRef(over)
  useEffect(() => {
    if (over && !was.current && !a.back) tap()
    was.current = over
  }, [over, a.back])

  const failed = a.state === 'failed'
  /** Our server never sent it, but the approval still works for a moment. Nothing is called failed before that ends. */
  const open = needsLastLook(a)
  const on = wayOn(a, now)
  const homeward = a.state === 'halfway' && a.way === 'back'

  const doing = async (which: Way | 'again', what: () => Promise<void>) => {
    setBusy(which)
    setProblem(undefined)
    try {
      await what()
    } catch (e) {
      setProblem(
        e instanceof PasskeyError
          ? passkeyProblem(e.problem, 'pay')
          : e instanceof WouldFail
            ? `${whyOf(e.reason)}. ${t`Nothing was sent.`} ${fixOf(e.reason) ?? ''}`
            : t`Couldn’t reach Stellar. Try again.`,
      )
    }
    setBusy(undefined)
  }
  const refill = () => {
    if (what.kind === 'give') return go(itemPath(what.item))
    writeWho(mine, link ? '' : what.to, {
      ...{ amount: fromUnits(BigInt(what.amount)), coin: what.coin.id, item: undefined },
      ...withMemo(what.memo),
      ...(link && { link: Math.round((link.until - minuteOf(a.at)) / 1_440) }),
    })
    go('/send/amount')
  }

  const detail = !over && a.no?.detail !== TODAY && (a.stuck?.detail ?? a.no?.detail)
  const details = detail && (
    <details className="wl-more">
      <summary>
        <ChevronRight size={16} />
        <Trans>See details</Trans>
      </summary>
      <p dir="ltr">{detail}</p>
    </details>
  )
  const { chip, step, inside } = over ? ended() : failed ? stopped() : a.stuck ? stuck() : going()

  function ended() {
    const left = what.kind === 'send' && a.end?.balances?.find((b) => b.id === what.coin.id)
    return {
      ...{ step: 'over', chip: a.back ? t`Back in your wallet` : t`Arrived` },
      inside: (
        <>
          {a.back ? (
            <>
              <Title className="sc-title">{t`${who} didn’t take it`}</Title>
              {a.no?.code === 'not-accepted' && (
                <p className="sc-say">
                  <Trans>Ask them which coin they take.</Trans>
                </p>
              )}
            </>
          ) : (
            <Title className="sr-only">{t`${sum(what)} arrived`}</Title>
          )}
          <Facts>
            <Fact name={t`When`}>{fullDate(a.at)}</Fact>
            <Fact name={t`Fee`}>{t`None`}</Fact>
            {left && what.kind === 'send' && (
              <Fact name={t`You have left`}>{ltr(`${exact(left.units)} ${what.coin.code}`)}</Fact>
            )}
          </Facts>
          <div className="sc-foot">
            <Button onClick={close}>{t`Done`}</Button>
            {a.end?.hash && (
              <a
                href={recordOf(a.network, a.end.hash)}
                target="_blank"
                rel="noreferrer"
                className="wl-text grid place-items-center"
              >
                <Trans>See the public record</Trans>
              </a>
            )}
          </div>
        </>
      ),
    }
  }

  function stopped() {
    const fix = (on === 'change' || a.no?.code === 'limit') && a.no && fixOf(a.no)
    return {
      ...{ step: open ? 'open' : 'failed', chip: worth(what) },
      inside: (
        <>
          <div role="status">
            <Title className="sc-title">
              {!open
                ? t`Didn’t go through`
                : on === 'retry'
                  ? ON_ITS_WAY.unsent.title
                  : ON_ITS_WAY.still.title}
            </Title>
            <p className="sc-say">
              {[
                `${a.no ? whyOf(a.no) : WHY[whyFailed(a)]}.`,
                what.kind === 'give'
                  ? t`It didn’t move.`
                  : !open
                    ? t`Your money didn’t move.`
                    : on === 'retry'
                      ? t`Your money hasn’t moved.`
                      : t`Your money hasn’t moved. We’ll know in two minutes.`,
                fix,
              ]
                .filter(Boolean)
                .join(' ')}
            </p>
          </div>
          {now - a.at > TIME.retry && (
            <Facts>
              <Fact name={t`When`}>{fullDate(a.at)}</Fact>
            </Facts>
          )}
          {details}
          <div className="sc-foot">
            <Wrong>{problem}</Wrong>
            {on ? (
              <>
                <Button
                  busy={!!busy}
                  onClick={on === 'retry' ? () => doing('again', () => wallet.retry(a, here())) : refill}
                >
                  {on === 'retry' ? t`Try again` : on === 'again' ? t`Pay again` : t`Change it`}
                </Button>
                <TextButton disabled={!!busy} onClick={close}>{t`Close`}</TextButton>
              </>
            ) : (
              <Button onClick={close}>{t`Close`}</Button>
            )}
          </div>
        </>
      ),
    }
  }

  function stuck() {
    return {
      ...{ step: 'stuck', chip: worth(what) },
      inside: (
        <>
          <div role="status">
            <Title className="sc-title">{ON_ITS_WAY.stuck.title}</Title>
            <p className="sc-say">
              {a.stuck && `${whyOf(a.stuck)}. `}
              {/* Our server and this device have both tried. From there only their passkey can move it. */}
              {a.byHand ? t`It’s still yours. Your passkey brings it back.` : ON_ITS_WAY.stuck.note}
            </p>
          </div>
          {details}
          <div className="sc-foot">
            <Wrong>{problem}</Wrong>
            <Button
              busy={busy === 'back'}
              disabled={!!busy || !online}
              onClick={() => doing('back', () => wallet.choose(a, 'back'))}
            >
              {t`Bring it back`}
            </Button>
            <TextButton
              busy={busy === 'finish'}
              disabled={!!busy || !online}
              onClick={() => doing('finish', () => wallet.choose(a, 'finish'))}
            >
              {t`Finish it`}
            </TextButton>
          </div>
        </>
      ),
    }
  }

  function going() {
    const { title, note } = ON_ITS_WAY[seen]
    const { steps, done } = stepsOf(a)
    const soon = a.job.onward && (seen === 'waiting' || seen === 'confirming')
    return {
      ...{ step: 'going', chip: worth(what) },
      inside: (
        <>
          <Title className="sc-title">
            {homeward ? t`Bringing it back` : link && MAKING.includes(seen) ? t`Making your link` : title}
          </Title>
          <Steps steps={steps} done={done} waits={['offline', 'unsent', 'away'].includes(seen)} />
          {/* Its room is kept, so nothing jumps as the words change. */}
          <p className="sc-say min-h-12" role="status">
            {soon ? twoSteps() : note}
          </p>
          <div className="sc-foot">
            {/* Under a second. If it takes longer they may go: this device keeps trying by itself. */}
            <Button quiet disabled={seen === 'handing'} onClick={close}>
              {t`Close`}
            </Button>
          </div>
        </>
      ),
    }
  }

  return (
    <Scene
      // At a one-time address it's still theirs, but this wallet's guard isn't what keeps it.
      state={isRunning(a) && a.stuck ? undefined : stands}
      above={
        link
          ? t`By link`
          : over && !a.back
            ? what.kind === 'give'
              ? t`Sent to ${who}`
              : t`You paid ${who}`
            : t`To ${who}`
      }
      held={<Held of={what} />}
      chip={
        <Cross of={chip}>
          <span className="sc-chip">
            {over && <Check size={18} />}
            {chip}
          </span>
        </Cross>
      }
      step={step}
    >
      {inside}
    </Scene>
  )
}
