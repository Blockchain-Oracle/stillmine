/** The whole payment, read once more before the passkey. Nothing leaves before that. */

import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { isContract, isMany } from '@stillmine/core/address'
import { atMinute, LINK, minuteIn } from '@stillmine/core/config'
import {
  type Action,
  keepsFor,
  NotSaved,
  needsHelper,
  paidTo,
  type Reason,
  type Send,
  type What,
} from '@stillmine/core/flow'
import { PasskeyError } from '@stillmine/core/keys/passkey'
import { isPaid, isPayable } from '@stillmine/core/people'
import { ltr } from '@stillmine/core/say'
import { type Lately, sentLately } from '@stillmine/core/send/check'
import { WouldFail } from '@stillmine/core/wallet'
import { ago, fixOf, whyOf } from '@stillmine/core/words'
import { useEffect, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { Check, FaceId } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useHome, useNow, useSaved, useWallet } from '../bindings.tsx'
import { type Draft, useDraft, writeDraft } from '../draft.ts'
import { Title, useWhileHere } from '../frame.tsx'
import { exact, Fact, Facts, fullDate, memoSaid, Soon, Wrong } from '../pieces.tsx'
import { useStands } from '../protection/own.tsx'
import { Scene } from '../scene.tsx'
import { approving } from './explain.ts'
import { giving, roundly, useAnswered, useReceiver, useTowards, useWorth, useWritten } from './payee.ts'
import { Asking, Held } from './top.tsx'

export function CheckPage() {
  const { id, owner } = useSaved()
  const d = useDraft(id)
  const [, go] = useLocation()
  const { online } = useAround()
  const { data: r, isError } = useReceiver(d.to)
  const { problem, theirs, lacks, what: sending } = useWritten(d)
  useAnswered(d)
  const now = d.item ? giving(d, owner, r) : sending
  // What they read is what gets paid. Nothing that changes while they read it may change it.
  const [what, setWhat] = useState<What | undefined>(now)
  if (!what && now) setWhat(now)
  // Another date is another payment: they chose it on this page.
  const [days, setDays] = useState(d.link)
  if (d.link && d.link !== days) {
    setDays(d.link)
    setWhat(now)
  }
  const back = d.item ? '/send' : '/send/amount'
  // Something is missing or wrong, and the page before says what. That can also be news about whoever gets it, which
  // came while they were reading.
  const wrong = what ? !d.item && theirs : isError || (d.item ? r : problem || lacks)
  const lost = !what && !d.link && !isPayable(d.to) ? '/send' : wrong ? back : undefined
  useEffect(() => {
    if (lost) go(lost, { replace: true })
  }, [lost, go])
  if (what) return <Checked key={days} {...{ what, back }} draft={d} />
  return (
    <Asking step="check" set onBack={() => go(back)}>
      <span className="ghost" role="status" aria-label={t`Checking`} style={{ width: 168, height: 26 }} />
      {!online && (
        <div className="sc-foot">
          <Button disabled>{t`You’re offline`}</Button>
        </div>
      )}
    </Asking>
  )
}

function Checked({ what, draft: d, back }: { what: What; draft: Draft; back: string }) {
  const { wallet } = useAroundWallet()
  const { actions } = useWallet()
  const { id } = useSaved()
  const { data: home } = useHome()
  const [, go] = useLocation()
  const state = useStands()
  // The draft is empty the moment it's approved, and this page is still in sight then.
  const towards = useTowards(d)
  const [above] = useState(towards)
  const worth = useWorth()
  const [check, setCheck] = useState<'going' | 'ready' | 'unreachable'>('going')
  const [no, setNo] = useState<Reason>()
  const [problem, setProblem] = useState<string>()
  const here = useWhileHere()
  const now = useNow()
  const coin = what.kind === 'send' ? what : undefined
  const link = coin?.link
  const [dating, setDating] = useState(false)
  const memo = coin?.memo
  const rows = home?.history?.rows ?? []
  const same = (list: readonly Action[]) => coin && sentLately(coin, list, rows, now)
  /** From the press on, it stays as they read it. Once approved, this payment would find itself. */
  const [pressed, setPressed] = useState<{ lately: Lately | undefined }>()
  const lately = pressed ? pressed.lately : same(actions)
  const busy = !!pressed
  const to = paidTo(what)
  const never = !!memo && !!home?.history && !rows.some((r) => isPaid(r) && r.who === to)

  const explain = (e: unknown) => {
    if (e instanceof WouldFail) return setNo(e.reason)
    const cancelled = e instanceof PasskeyError && e.problem === 'cancelled'
    if (!(e instanceof PasskeyError || e instanceof NotSaved)) setCheck('unreachable')
    setProblem(
      cancelled && lately?.is === 'going'
        ? t`Cancelled. The first one is still on its way.`
        : cancelled && lately?.is === 'open'
          ? t`Cancelled. The first one could still arrive.`
          : approving(e),
    )
  }
  const ask = () => {
    const page = here()
    setCheck('going')
    setProblem(undefined)
    wallet.prepare(what).then(
      () => page.aborted || setCheck('ready'),
      (e) => page.aborted || explain(e),
    )
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: once for each payment
  useEffect(ask, [])

  const pay = async () => {
    const page = here()
    setPressed({ lately })
    setProblem(undefined)
    try {
      // The same dry run if it's fresh, a new one if they took their time.
      const ready = await wallet.prepare(what)
      // Another window may have paid this since. Then the page says so, and they press again if they mean it.
      await wallet.catchUp()
      if (!lately && same(wallet.get().actions)) return setPressed(undefined)
      const paid = await wallet.pay(ready, page)
      if (page.aborted) return
      go(`/payment/${paid}`, { replace: true })
      writeDraft(id)
    } catch (e) {
      if (page.aborted) return
      explain(e)
      setPressed(undefined)
    }
  }

  /** What they should know first is the page's own heading. */
  const [title, say] = no
    ? [whyOf(no), [t`Nothing was sent.`, fixOf(no)].filter(Boolean).join(' ')]
    : lately
      ? [
          t`Pay again?`,
          lately.is === 'going'
            ? t`The first one is still on its way.`
            : lately.is === 'open'
              ? t`The first one could still arrive. We’ll know in two minutes.`
              : t`You paid the same amount here ${ago(lately.at, now)}.`,
        ]
      : [
          link ? t`Whoever has the link has the money` : coin ? t`Check and pay` : t`Check and send`,
          link
            ? t`So send it only to the person it’s for.`
            : never
              ? t`First time here? Try a small amount first.`
              : undefined,
        ]
  const mayAdd = !!coin && !link && !memo && !coin.opens && !isMany(to) && !isContract(to)
  const over = { above, state, held: <Held of={what} />, says: worth(what) }
  if (dating)
    return (
      <Scene {...over} step="date" onBack={() => setDating(false)}>
        <WhatDate
          now={d.link}
          onPick={(days) => {
            setDating(false)
            writeDraft(id, { link: days })
          }}
        />
      </Scene>
    )
  return (
    <Scene
      {...over}
      step={no ? 'no' : 'check'}
      // While their passkey is asking, there's one thing to answer.
      onBack={() => !busy && go(back)}
    >
      <Title className="sc-title">{title}</Title>
      {say && (
        <p className="sc-say" role={no ? 'alert' : undefined}>
          {say}
        </p>
      )}
      <Facts>
        {link ? (
          <Fact name={t`Goes back`}>
            {fullDate(atMinute(link))}
            <small>
              <span className="inline-block">{t`If nobody takes it`}</span>
              {!busy && !no && (
                <button type="button" className="wl-change" onClick={() => setDating(true)}>
                  <Trans>Change</Trans>
                </button>
              )}
            </small>
          </Fact>
        ) : (
          <Fact name={t`Address`} whole={to}>
            {coin?.opens && t`New. This opens it.`}
          </Fact>
        )}
        {memo && (
          <Fact name={t`Memo`}>
            {memoSaid(memo)}
            {/* Some exchanges only read one of the two, so it's said, and can be changed. */}
            {memo.kind !== 'hash' && (
              <small>
                {memo.kind === 'id' ? t`As a number` : t`As text`}
                {!d.fixed && !busy && (
                  <button
                    type="button"
                    className="wl-change"
                    onClick={() => go('/send/memo', { state: 'check' })}
                  >
                    <Trans>Change</Trans>
                  </button>
                )}
              </small>
            )}
          </Fact>
        )}
        {!no && (
          <>
            {mayAdd && (
              <Fact name={t`Memo`}>
                <button
                  type="button"
                  className="wl-change"
                  disabled={busy}
                  onClick={() => go('/send/memo', { state: 'check' })}
                >
                  <Trans>Add one</Trans>
                </button>
              </Fact>
            )}
            <Fact name={t`Fee`}>
              {check === 'ready' ? (
                t`None. We pay it.`
              ) : check === 'going' ? (
                <Soon label={t`Checking`} />
              ) : (
                '—'
              )}
              {needsHelper(what) && (
                <small>{t`${ltr(`${exact(roundly(keepsFor(what as Send)))} XLM`)} goes along and comes back`}</small>
              )}
            </Fact>
            {!link && (
              <Fact name={t`Arrives`}>
                {needsHelper(what) ? t`In about 15 seconds` : t`In under 10 seconds`}
              </Fact>
            )}
          </>
        )}
      </Facts>
      <div className="sc-foot">
        <Wrong>{problem}</Wrong>
        {no ? (
          no.code === 'renew' ? (
            <Button onClick={() => go('/protection')}>{t`Renew it`}</Button>
          ) : no.code === 'each-holder' ? (
            <Button onClick={() => go('/send/amount', { state: 'coins' })}>{t`Use another coin`}</Button>
          ) : (
            <Button onClick={() => go(back)}>{t`Go back`}</Button>
          )
        ) : check === 'unreachable' ? (
          <Button onClick={ask}>{t`Try again`}</Button>
        ) : (
          <Button busy={busy} disabled={check !== 'ready'} onClick={pay}>
            {busy ? t`Waiting` : link ? t`Make the link` : lately ? t`Pay again` : coin ? t`Pay` : t`Send`}
            {busy ? (
              <span className="sr-only">
                <Trans>for your passkey</Trans>
              </span>
            ) : (
              <FaceId size={20} />
            )}
          </Button>
        )}
      </div>
    </Scene>
  )
}

const WhatDate = ({ now, onPick }: { now?: number; onPick: (days: number) => void }) => (
  <>
    <Title className="sc-title">{t`When does it come back?`}</Title>
    <p className="sc-say">
      <Trans>That’s if nobody takes it. You can cancel any time before.</Trans>
    </p>
    <ul className="sc-list">
      {LINK.days.map((days) => (
        <li key={days}>
          <button
            type="button"
            className="sc-row"
            aria-current={days === now || undefined}
            onClick={() => onPick(days)}
          >
            <span className="sc-what">
              <b>{plural(days, { one: 'In # day', other: 'In # days' })}</b>
              <small>{fullDate(atMinute(minuteIn(days, Date.now())))}</small>
            </span>
            {days === now && <Check size={20} className="flex-none" />}
          </button>
        </li>
      ))}
    </ul>
  </>
)
