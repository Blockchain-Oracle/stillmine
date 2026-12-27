/** One of them, from its approval to its end. The amount stays on the field, and what came of it is said below. */
import { t } from '@lingui/core/macro'
import { TIME } from '@stillmine/core/config'
import {
  type Action,
  type Earn,
  goesIn,
  look,
  moved,
  needsLastLook,
  TODAY,
  wayOn,
  whyFailed,
} from '@stillmine/core/flow'
import { fromUnits, toUnits } from '@stillmine/core/money'
import { ltr } from '@stillmine/core/say'
import { ON_ITS_WAY } from '@stillmine/core/words'
import { useEffect, useRef } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../../data.tsx'
import { Check } from '../../../icons.tsx'
import { Button } from '../../../parts.tsx'
import { useHome, useNow, usePool, useSaved } from '../../bindings.tsx'
import { Coins, Cross, Steps } from '../../drawn.tsx'
import { Title, useBack } from '../../frame.tsx'
import { tap } from '../../landing.ts'
import { useWorth } from '../../pay/payee.ts'
import { brief, codeOf, Details, exact, Fact, Facts, fullDate, OnRecord, TextButton } from '../../pieces.tsx'
import { useStands } from '../../protection/own.tsx'
import { Scene } from '../../scene.tsx'
import { writeEarn } from '../draft.ts'
import { fixEarn, whyEarn } from '../says.ts'
import { DID, DO, DOING, YOU } from '../words.ts'

const XLM = 'native'
const about = (units: bigint, coin: string) => ltr(`${brief(fromUnits(units))}\u00a0${codeOf(coin)}`)
const many = (units: bigint | string, coin: string) => ltr(`${exact(units)}\u00a0${codeOf(coin)}`)

export function Earning({ of: a, what: w }: { of: Action; what: Earn }) {
  const { id } = useSaved()
  const { data: home } = useHome()
  const { data: pool } = usePool(true)
  const [, go] = useLocation()
  const { online } = useAround()
  const now = useNow(500)
  const stands = useStands()
  const worth = useWorth()
  const close = useBack('/earn')
  const over = a.state === 'done'
  const was = useRef(over)
  useEffect(() => {
    if (over && !was.current) tap()
    was.current = over
  }, [over])

  /** Stellar's own record of it. After more than one try, only that says which of them happened. */
  const row = home?.history?.rows.find((r) => r.kind === 'earn' && r.hash === a.end?.hash && !r.unsure)
  const unread = over && !!a.tried && !row
  const is = {
    does: (over && a.tried && row?.does) || w.does,
    coin: (over && row?.coin) || w.coin,
    // What went in to pay everything back was a speck more, and that speck came back.
    amount:
      over && row?.amount ? toUnits(row.amount) : over && !a.tried ? moved(w, a.end?.got) : BigInt(w.amount),
  }
  const { chip, step, inside } = over ? ended() : a.state === 'failed' ? stopped() : going()

  function ended() {
    const { does, coin } = is
    // Once the pool was read after it.
    const mine = !unread && pool && a.end && pool.block >= a.end.block ? pool.mine : undefined
    const owed = Object.entries(mine?.owed ?? {}).find(([, n]) => n > 0n)
    const down = mine?.down[XLM] ?? 0n
    const free = does === 'pay-back' && !!mine && !owed && down > 0n
    const has =
      home && a.end && home.block >= a.end.block ? home.coins.find((c) => c.id === coin.id) : undefined
    const title = unread
      ? DID[does]
      : does === 'lend'
        ? t`It earns from now on`
        : does === 'put-down'
          ? t`It stands behind your loan now`
          : does === 'pay-back'
            ? !mine
              ? t`It’s paid back`
              : owed
                ? t`You still owe ${about(owed[1], owed[0])}`
                : t`You owe nothing now`
            : t`It’s in your wallet`
    return {
      ...{ step: 'over', chip: DID[does] },
      inside: (
        <>
          <Title className="sc-title">{title}</Title>
          {unread && <p className="sc-say" role="status">{t`Reading what happened from Stellar.`}</p>}
          <Facts>
            <Fact name={t`When`}>{fullDate(a.at)}</Fact>
            <Fact name={t`Fee`}>{t`None`}</Fact>
            {mine && (does === 'lend' || does === 'take-out') && (
              <Fact name={t`Lent now`}>
                {(mine.lent[coin.id] ?? 0n) > 0n ? about(mine.lent[coin.id] ?? 0n, coin.id) : t`Nothing`}
              </Fact>
            )}
            {mine && ['borrow', 'pay-back', 'put-down', 'take-back'].includes(does) && down > 0n && (
              <Fact name={t`Put down`}>
                {about(down, XLM)}
                {does === 'borrow' && owed && <small>{t`You owe ${about(owed[1], owed[0])}`}</small>}
              </Fact>
            )}
            {has && !goesIn(does) && !unread && (
              <Fact name={t`You have now`}>{many(toUnits(has.amount), coin.id)}</Fact>
            )}
          </Facts>
          <div className="sc-foot">
            {free ? (
              <>
                <Button
                  onClick={() => {
                    writeEarn(id, { does: 'take-back', amount: fromUnits(down), all: true })
                    go('/earn/take-back/check')
                  }}
                >{t`Take your XLM back`}</Button>
                <TextButton onClick={close}>{t`Done`}</TextButton>
              </>
            ) : (
              <Button onClick={close}>{t`Done`}</Button>
            )}
            {a.end?.hash && <OnRecord network={a.network} hash={a.end.hash} />}
          </div>
        </>
      ),
    }
  }

  function stopped() {
    const on = wayOn(a, now)
    const why = whyFailed(a)
    /** Nothing is called failed before its approval ends. */
    const title = needsLastLook(a) ? ON_ITS_WAY.unsent.title : t`Didn’t go through`
    const reason = whyEarn(a.no ?? { code: why })
    const again = () => {
      const { does, coin, amount, all, down } = w
      // The next one takes this one's number while this one could still happen, so only one of the two ever does.
      writeEarn(id, {
        does,
        coin: coin.id,
        amount: fromUnits(BigInt(amount)),
        all,
        of: a.id,
        covers: down?.covers,
      })
      go(does === 'collect' ? '/earn/collect' : `/earn/${does}`)
    }
    return {
      ...{ step: 'failed', chip: worth(w) },
      inside: (
        <>
          <div role="status">
            <Title className="sc-title">{title}</Title>
            <p className="sc-say">
              {[
                title !== reason && `${reason}.`,
                needsLastLook(a) ? t`Your money hasn’t moved.` : t`Your money didn’t move.`,
                a.no && fixEarn(a.no),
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
    const waits = ['offline', 'unsent', 'still'].includes(seen)
    return {
      ...{ step: 'going', chip: worth(w) },
      inside: (
        <>
          <Title className="sc-title">{waits ? title : DOING[w.does]}</Title>
          <Steps
            steps={[
              { name: t`Approve`, ms: 400 },
              { name: DO[w.does], ms: 1_500 },
              { name: t`Confirm`, ms: 6_000 },
            ]}
            done={a.sent ? 2 : 1}
            waits={['offline', 'unsent', 'away'].includes(seen)}
          />
          <p className="sc-say min-h-12" role="status">
            {seen === 'still'
              ? t`Stellar hasn’t answered yet. Don’t do it again until we know. You can close this.`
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
      above={over ? '' : YOU[w.does]}
      held={<Coins amount={exact(is.amount)} code={is.coin.code} />}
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
