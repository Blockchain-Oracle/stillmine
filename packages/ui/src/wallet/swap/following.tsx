/** A swap from its approval to its end. What they gave stays on the field, and what came of it is said below. */

import { t } from '@lingui/core/macro'
import { TIME } from '@stillmine/core/config'
import { type Action, look, needsLastLook, type Swap, TODAY, wayOn, whyFailed } from '@stillmine/core/flow'
import { fromUnits, toUnits } from '@stillmine/core/money'
import { ltr } from '@stillmine/core/say'
import { ON_ITS_WAY, WHY } from '@stillmine/core/words'
import { useEffect, useRef } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { Check } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useHome, useNow, useSaved } from '../bindings.tsx'
import { Coins, Cross, Steps } from '../drawn.tsx'
import { Title, useBack } from '../frame.tsx'
import { tap } from '../landing.ts'
import { brief, Details, exact, Fact, Facts, fullDate, OnRecord, TextButton } from '../pieces.tsx'
import { useStands } from '../protection/own.tsx'
import { Scene } from '../scene.tsx'
import { writeSwap } from './draft.ts'
import { fixSwap, whySwap } from './says.ts'

export function Swapping({ of: a, what: w }: { of: Action; what: Swap }) {
  const { id } = useSaved()
  const { data: home } = useHome()
  const [, go] = useLocation()
  const { online } = useAround()
  const now = useNow(500)
  const stands = useStands()
  const close = useBack()
  const over = a.state === 'done'
  const was = useRef(over)
  useEffect(() => {
    if (over && !was.current) tap()
    was.current = over
  }, [over])

  const many = (units: bigint | string, code: string) => ltr(`${exact(units)}\u00a0${code}`)
  /** Stellar's own record of it. One that only our server speaks of isn't that. */
  const row = home?.history?.rows.find((r) => r.kind === 'swapped' && r.hash === a.end?.hash && !r.unsure)
  /**
   * After more than one try, only that record says which of them happened, and so what they gave and got. Otherwise it's
   * this one, and Stellar said what it brought.
   */
  const its = a.tried || a.end?.got === undefined ? row : undefined
  const gave = its?.gave ?? { coin: w.coin, amount: fromUnits(BigInt(w.amount)) }
  const into = its?.coin ?? w.into
  const got = its?.amount ? toUnits(its.amount) : a.tried ? undefined : a.end?.got
  /** It happened, and which of their tries it was isn't read yet. */
  const unread = over && !!a.tried && !row
  const about = t`For about ${ltr(`${brief(fromUnits(BigInt(w.gets)))}\u00a0${w.into.code}`)}`

  const { chip, step, inside } = over ? ended() : a.state === 'failed' ? stopped() : going()

  function ended() {
    // Once their money was read after it.
    const read = home && a.end && home.block >= a.end.block ? home.coins : []
    const left = [into, gave.coin].flatMap((c) => {
      const has = read.find((x) => x.id === c.id)
      return has ? [many(toUnits(has.amount), c.code)] : []
    })
    return {
      ...{ step: 'over', chip: t`Swapped` },
      inside: (
        <>
          <Title className="sc-title">
            {got !== undefined
              ? t`You got ${many(got, into.code)}`
              : unread
                ? t`Swapped`
                : t`You got at least ${many(w.least, w.into.code)}`}
          </Title>
          {unread && <p className="sc-say" role="status">{t`Reading what you gave and got from Stellar.`}</p>}
          <Facts>
            <Fact name={t`When`}>{fullDate(a.at)}</Fact>
            <Fact name={t`Fee`}>{t`None`}</Fact>
            {!unread && left[0] && (
              <Fact name={t`You have now`}>
                {left[0]}
                {left[1] && <small>{left[1]}</small>}
              </Fact>
            )}
          </Facts>
          <div className="sc-foot">
            <Button onClick={close}>{t`Done`}</Button>
            {a.end?.hash && <OnRecord network={a.network} hash={a.end.hash} />}
          </div>
        </>
      ),
    }
  }

  function stopped() {
    const on = wayOn(a, now)
    const why = whyFailed(a)
    /** Nothing is called failed before its approval ends. That the price moved is true either way. */
    const title =
      why === 'price-moved' || why === 'no-route'
        ? WHY[why]
        : needsLastLook(a)
          ? ON_ITS_WAY.unsent.title
          : t`Didn’t go through`
    const reason = whySwap(a.no ?? { code: why })
    const refill = () => {
      const { coin, into, moves } = w
      writeSwap(id, { give: coin.id, into: into.id, amount: fromUnits(BigInt(w.amount)), moves, of: a.id })
      // The next one takes this one's number while this one could still happen, so only one of the two ever does.
      go(why === 'no-route' ? '/swap' : '/swap/check')
    }
    return {
      ...{ step: 'failed', chip: about },
      inside: (
        <>
          <div role="status">
            <Title className="sc-title">{title}</Title>
            <p className="sc-say">
              {[
                title !== reason && `${reason}.`,
                needsLastLook(a) ? t`Your money hasn’t moved.` : t`Your money didn’t move.`,
                a.no && fixSwap(a.no),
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
          {a.no?.detail && a.no.detail !== TODAY && <Details>{a.no.detail}</Details>}
          <div className="sc-foot">
            {on ? (
              <>
                <Button onClick={refill}>
                  {why === 'price-moved'
                    ? t`See the new price`
                    : why === 'no-route'
                      ? t`Change it`
                      : t`Try again`}
                </Button>
                <TextButton onClick={close}>{t`Close`}</TextButton>
              </>
            ) : (
              <Button onClick={close}>{t`Close`}</Button>
            )}
          </div>
        </>
      ),
    }
  }

  function going() {
    const seen = look(a, now, online)
    const { title, note } = ON_ITS_WAY[seen]
    const waits = ['offline', 'unsent', 'still'].includes(seen)
    return {
      ...{ step: 'going', chip: about },
      inside: (
        <>
          <Title className="sc-title">{waits ? title : t`Swapping`}</Title>
          <Steps
            steps={[
              { name: t`Approve`, ms: 400 },
              { name: t`Swap`, ms: 1_500 },
              { name: t`Confirm`, ms: 6_000 },
            ]}
            done={a.sent ? 2 : 1}
            waits={['offline', 'unsent', 'away'].includes(seen)}
          />
          <p className="sc-say min-h-12" role="status">
            {seen === 'still'
              ? t`Stellar hasn’t answered yet. Don’t swap it again until we know. You can close this.`
              : note}
          </p>
          <div className="sc-foot">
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
      state={stands}
      above={over && !unread ? t`You gave` : t`You give`}
      held={
        <Coins
          amount={exact(over ? toUnits(gave.amount) : w.amount)}
          code={over ? gave.coin.code : w.coin.code}
        />
      }
      chip={
        <Cross of={chip}>
          <span className="sc-chip">
            {over && <Check size={18} />}
            {chip && <span>{chip}</span>}
          </span>
        </Cross>
      }
      step={step}
    >
      {inside}
    </Scene>
  )
}
