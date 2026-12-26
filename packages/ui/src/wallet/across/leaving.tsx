/** Dollars to another network, from the approval to their end. They've arrived once Circle saw them land there. */

import { t } from '@lingui/core/macro'
import { OTHERS, TIME } from '@stillmine/core/config'
import { type Action, look, needsLastLook, type Out, TODAY, wayOn, whyFailed } from '@stillmine/core/flow'
import { fromUnits } from '@stillmine/core/money'
import { fixOf, ON_ITS_WAY, short, WHY, whyOf } from '@stillmine/core/words'
import { useEffect, useRef } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { Check } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useNow, useSaved } from '../bindings.tsx'
import { writeWho } from '../draft.ts'
import { Coins, Cross, Steps } from '../drawn.tsx'
import { Title, useBack } from '../frame.tsx'
import { tap } from '../landing.ts'
import { useWorth } from '../pay/payee.ts'
import { Details, exact, Fact, Facts, fullDate, TextButton } from '../pieces.tsx'
import { useStands } from '../protection/own.tsx'
import { Scene } from '../scene.tsx'
import { ByHand, RecordThere } from './arriving.tsx'
import { dollars } from './says.ts'

export function Leaving({ of: a, what: w }: { of: Action; what: Out }) {
  const { id } = useSaved()
  const [, go] = useLocation()
  const { online } = useAround()
  const now = useNow(500)
  const stands = useStands()
  const close = useBack()
  const worth = useWorth()(w)
  const place = OTHERS[w.there].name
  const over = a.state === 'done'
  const was = useRef(over)
  useEffect(() => {
    if (over && !was.current) tap()
    was.current = over
  }, [over])
  const { chip, step, inside } = over ? ended() : a.state === 'failed' ? stopped() : going()

  function ended() {
    return {
      ...{ step: 'over', chip: t`Arrived` },
      inside: (
        <>
          <Title className="sr-only">{t`${dollars(BigInt(w.amount) - BigInt(w.fee))} arrived`}</Title>
          <Facts>
            <Fact name={t`They got`}>{dollars(BigInt(w.amount) - BigInt(w.fee))}</Fact>
            <Fact name={t`Fee`}>{dollars(w.fee)}</Fact>
            <Fact name={t`When`}>{fullDate(a.at)}</Fact>
            <Fact name={t`Address`} whole={w.to}>
              {t`On ${place}`}
            </Fact>
          </Facts>
          <div className="sc-foot">
            <Button onClick={close}>{t`Done`}</Button>
            {a.end?.there && <RecordThere at={w.there} hash={a.end.there} />}
          </div>
        </>
      ),
    }
  }

  function stopped() {
    const on = wayOn(a, now)
    const open = needsLastLook(a)
    const reason = a.no ? whyOf(a.no) : WHY[whyFailed(a)]
    const again = () => {
      writeWho(id, w.to, { there: w.there, amount: fromUnits(BigInt(w.amount)), said: { other: true } })
      // The next one takes this one's number while this one could still happen, so only one of the two ever does.
      go('/send/check')
    }
    return {
      ...{ step: 'failed', chip: worth },
      inside: (
        <>
          <div role="status">
            <Title className="sc-title">{open ? ON_ITS_WAY.unsent.title : t`Didn’t go through`}</Title>
            <p className="sc-say">
              {[
                `${reason}.`,
                open ? t`Your money hasn’t moved.` : t`Your money didn’t move.`,
                a.no && fixOf(a.no),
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
                <Button onClick={again}>{t`Try again`}</Button>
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
    const left = a.state === 'halfway'
    const late = left && now - a.since > TIME.across
    return {
      ...{ step: 'going', chip: worth },
      inside: (
        <>
          <Title className="sc-title">
            {left ? (late ? t`Taking longer than usual` : t`On its way`) : title}
          </Title>
          <Steps
            steps={[
              { name: t`Approve`, ms: 400 },
              { name: t`Leave ${'Stellar'}`, ms: 6_000 },
              { name: t`Arrive on ${place}`, ms: 20_000 },
            ]}
            done={left ? 2 : 1}
            waits={['offline', 'unsent', 'away'].includes(seen) || (left && !online)}
          />
          <p className="sc-say min-h-12" role="status">
            {!left
              ? note
              : !online
                ? t`You’re offline. It carries on without you.`
                : late
                  ? t`It has left Stellar and can’t get lost. Circle hands it over on ${place}. You can close this.`
                  : t`Takes about 30 seconds. You can close this.`}
          </p>
          <div className="sc-foot">
            <Button quiet disabled={seen === 'handing'} onClick={close}>
              {t`Close`}
            </Button>
            {late && a.mid?.hash && <ByHand from="stellar" hash={a.mid.hash} />}
          </div>
        </>
      ),
    }
  }

  return (
    <Scene
      {...{ step }}
      state={stands}
      above={over ? t`You paid ${short(w.to)}` : t`To ${short(w.to)}`}
      held={<Coins amount={exact(w.amount)} code="USDC" />}
      chip={
        <Cross of={chip}>
          <span className="sc-chip">
            {over && <Check size={18} />}
            {chip}
          </span>
        </Cross>
      }
    >
      {inside}
    </Scene>
  )
}
