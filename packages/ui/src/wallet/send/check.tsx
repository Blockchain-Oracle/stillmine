/** The whole payment, read once more before the passkey. Nothing leaves before that. */
import { t } from '@lingui/core/macro'
import { atMinute } from '@stillmine/core/config'
import {
  type Action,
  keepsFor,
  NotSaved,
  needsHelper,
  paidTo,
  type Reason,
  type What,
} from '@stillmine/core/flow'
import { PasskeyError } from '@stillmine/core/keys/passkey'
import { isPaid } from '@stillmine/core/people'
import { ltr } from '@stillmine/core/say'
import type { Lately } from '@stillmine/core/send/check'
import { sentLately } from '@stillmine/core/send/receiver'
import { WouldFail } from '@stillmine/core/wallet'
import { ago, fixOf, whyOf } from '@stillmine/core/words'
import { type CSSProperties, useEffect, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useHome, useNow, useSaved, useWallet } from '../bindings.tsx'
import type { Draft } from '../draft.ts'
import { useWhileHere } from '../frame.tsx'
import { approving } from '../pay/explain.ts'
import { roundly, usePayee, useWorth } from '../pay/payee.ts'
import { exact, fullDate, sum } from '../pieces.tsx'
import { memoSaid, Soon } from '../pieces-more.tsx'
import { Foot, Line, Lines, Moving } from '../swap/deal.tsx'
import { Slide } from '../swap/slide.tsx'
import { Ends } from './ends.tsx'
import { aCoin, anItem, between } from './portrait.tsx'

export function Checked({
  what,
  draft: d,
  wrote,
  onBusy,
  onBack,
  onOther,
  onPaid,
}: {
  what: What
  draft: Draft
  /** What it's for, in the words of whoever asked for it. */
  wrote?: string | undefined
  /** Their passkey is asking now, so the drawer stays. */
  onBusy: (busy: boolean) => void
  onBack: () => void
  /** Something else has to change first. */
  onOther: (view: 'memo' | 'coin') => void
  onPaid: (id: string) => void
}) {
  const { wallet } = useAroundWallet()
  const { actions } = useWallet()
  const { owner, name: mine } = useSaved()
  const { data: home } = useHome()
  const { online } = useAround()
  const [, go] = useLocation()
  // The draft is empty the moment it's approved, and this is still in sight then.
  const payee = usePayee(d)
  const [name] = useState(payee)
  const worth = useWorth()
  const [check, setCheck] = useState<'going' | 'ready' | 'unreachable'>('going')
  const [no, setNo] = useState<Reason>()
  const [problem, setProblem] = useState<string>()
  const here = useWhileHere()
  const now = useNow()
  const coin = what.kind === 'send' ? what : undefined
  const link = coin?.link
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
    onBusy(true)
    setProblem(undefined)
    const stop = () => [setPressed(undefined), onBusy(false)]
    try {
      // The same dry run if it's fresh, a new one if they took their time.
      const ready = await wallet.prepare(what)
      // Another window may have paid this since. Then the page says so, and they press again if they mean it.
      await wallet.catchUp()
      if (!lately && same(wallet.get().actions)) return void stop()
      const paid = await wallet.pay(ready, page)
      if (!page.aborted) onPaid(paid)
    } catch (e) {
      if (page.aborted) return
      explain(e)
      stop()
    }
  }

  const amount = sum(what)
  const [title, says] = no
    ? [`${whyOf(no)}.`, [t`Nothing was sent.`, fixOf(no)].filter(Boolean).join(' ')]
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
          undefined,
          link
            ? t`Whoever has the link has the money. So send it only to the person it’s for.`
            : never
              ? t`First time here? Try a small amount first.`
              : undefined,
        ]
  return (
    <div className="ck">
      <Moving
        of={between(
          { of: owner, name: mine },
          link ? {} : { of: to, name: usualName(name, to) },
          what.kind === 'give' ? anItem(what.item) : aCoin(what.kind === 'send' ? what.coin.id : ''),
        )}
        done={0}
        state="ready"
      />
      <p className="go-says">
        <b style={{ '--n': amount.length } as CSSProperties}>{amount}</b>
        <span>
          {[what.kind !== 'give' && worth(what), link ? '' : t`to ${name}`].filter(Boolean).join(' ')}
        </span>
      </p>
      {says && (
        <p className="ck-says" data-warns={!!no || !!lately || undefined} role={no ? 'alert' : undefined}>
          {title && <b>{title} </b>}
          {says}
        </p>
      )}
      <Lines>
        {link ? (
          <Line name={t`Goes back`}>
            {fullDate(atMinute(link))}
            <small>{t`If nobody takes it`}</small>
          </Line>
        ) : (
          <Line name={t`Address`}>
            <Ends of={to} copies={false} />
            {coin?.opens && <small>{t`New. This opens it.`}</small>}
          </Line>
        )}
        {wrote && (
          <Line name={t`They wrote`}>
            <bdi>{wrote}</bdi>
          </Line>
        )}
        {memo && (
          <Line name={t`Memo`}>
            {/* Some exchanges only read one of the two, so it's said, and can be changed. */}
            {d.fixed || busy || memo.kind === 'hash' ? (
              memoSaid(memo)
            ) : (
              <button type="button" className="ck-change" onClick={() => onOther('memo')}>
                {memoSaid(memo)}
              </button>
            )}
            {memo.kind !== 'hash' && <small>{memo.kind === 'id' ? t`As a number` : t`As text`}</small>}
          </Line>
        )}
        {!no && (
          <Line name={t`Fee`}>
            {check === 'ready' ? (
              t`None. We pay it.`
            ) : check === 'going' && online ? (
              <Soon label={t`Checking`} />
            ) : (
              '—'
            )}
            {needsHelper(what) && what.kind === 'send' && (
              <small>{t`${ltr(`${exact(roundly(keepsFor(what)))} XLM`)} goes along and comes back`}</small>
            )}
          </Line>
        )}
        {!no && !link && (
          <Line name={t`Arrives`}>{needsHelper(what) ? t`In about 15 seconds` : t`In under 10 seconds`}</Line>
        )}
      </Lines>
      <Foot wrong={problem}>
        {no ? (
          no.code === 'renew' ? (
            <Button onClick={() => go('/protection')}>{t`Renew it`}</Button>
          ) : no.code === 'each-holder' ? (
            <Button onClick={() => onOther('coin')}>{t`Use another coin`}</Button>
          ) : (
            <Button onClick={onBack}>{t`Go back`}</Button>
          )
        ) : !online && !busy ? (
          <Button disabled>{t`You’re offline`}</Button>
        ) : check === 'unreachable' ? (
          <Button onClick={ask}>{t`Try again`}</Button>
        ) : (
          <Slide
            says={
              busy
                ? t`Waiting for your passkey`
                : link
                  ? t`Slide to make the link`
                  : lately
                    ? t`Slide to pay again`
                    : coin
                      ? t`Slide to pay`
                      : t`Slide to send`
            }
            {...{ busy }}
            asks
            off={check !== 'ready'}
            onYes={() => void pay()}
          />
        )}
      </Foot>
    </div>
  )
}
/** A name goes on their face as a letter. An address has none. */
export const usualName = (name: string, address: string) =>
  name.includes('…') || name === address ? undefined : name
