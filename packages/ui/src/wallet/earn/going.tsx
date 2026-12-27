/** From the yes to the end, in the same drawer. The coin is with the pool, or with them, once Stellar has it. */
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
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { Button } from '../../parts.tsx'
import { useHome, useNow, usePool, useSaved } from '../bindings.tsx'
import { brief, codeOf, Details, fullDate, OnRecord, TextButton } from '../pieces.tsx'
import { Foot, Line, Lines, many, Way } from '../swap/deal.tsx'
import { View } from '../swap/going.tsx'
import { useSidesOf } from './check.tsx'
import { writeEarn } from './draft.ts'
import { fixEarn, whyEarn } from './says.ts'
import { DID } from './words.ts'

const XLM = 'native'
const about = (units: bigint, coin: string) => ltr(`${brief(fromUnits(units))}\u00a0${codeOf(coin)}`)

export function Follow({ of: a, what: w, onClose }: { of: Action; what: Earn; onClose: () => void }) {
  const { id } = useSaved()
  const { data: home } = useHome()
  const { data: pool } = usePool(true)
  const [, go] = useLocation()
  const { online } = useAround()
  const now = useNow(500)
  const over = a.state === 'done'
  /** Stellar's own record of it. After more than one try, only that says which of them happened. */
  const row = home?.history?.rows.find((r) => r.kind === 'earn' && r.hash === a.end?.hash && !r.unsure)
  const unread = over && !!a.tried && !row
  const does = (over && a.tried && row?.does) || w.does
  const coin = (over && row?.coin) || w.coin
  const sides = useSidesOf({ ...w, does, coin })
  /** It takes the place of this one, and still knows which page it's over. */
  const next = (to: string) => go(to, { replace: true, state: window.history.state })

  if (over) {
    // What went in to pay everything back was a speck more, and that speck came back.
    const amount = row?.amount ? toUnits(row.amount) : a.tried ? BigInt(w.amount) : moved(w, a.end?.got)
    // Once the pool was read after it.
    const mine = !unread && pool && a.end && pool.block >= a.end.block ? pool.mine : undefined
    const owed = Object.entries(mine?.owed ?? {}).find(([, n]) => n > 0n)
    const down = mine?.down[XLM] ?? 0n
    const free = does === 'pay-back' && !!mine && !owed && down > 0n
    const has =
      home && a.end && home.block >= a.end.block ? home.coins.find((c) => c.id === coin.id) : undefined
    const comes = !goesIn(does)
    const says = unread
      ? t`Reading what happened from Stellar.`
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
    return (
      <View
        {...{ sides, says }}
        state="done"
        done={1}
        good={comes && !unread}
        big={unread ? DID[does] : `${comes ? '+' : ''}${many(amount, coin.id)}`}
      >
        <Lines>
          {mine && (does === 'lend' || does === 'take-out') && (
            <Line name={t`Lent now`}>
              {(mine.lent[coin.id] ?? 0n) > 0n ? about(mine.lent[coin.id] ?? 0n, coin.id) : t`Nothing`}
            </Line>
          )}
          {mine && ['borrow', 'pay-back', 'put-down', 'take-back'].includes(does) && down > 0n && (
            <Line name={t`Put down`}>{about(down, XLM)}</Line>
          )}
          {mine && does === 'borrow' && owed && <Line name={t`You owe`}>{about(owed[1], owed[0])}</Line>}
          {has && comes && !unread && (
            <Line name={t`You have now`}>{many(toUnits(has.amount), coin.id)}</Line>
          )}
          <Line name={t`Fee`}>{t`None`}</Line>
        </Lines>
        <Foot>
          {free ? (
            <>
              <Button
                onClick={() => {
                  writeEarn(id, { does: 'take-back', amount: fromUnits(down), all: true })
                  next('/earn/take-back/check')
                }}
              >{t`Take your XLM back`}</Button>
              <TextButton onClick={onClose}>{t`Done`}</TextButton>
            </>
          ) : (
            <Button onClick={onClose}>{t`Done`}</Button>
          )}
          {a.end?.hash && <OnRecord network={a.network} hash={a.end.hash} />}
        </Foot>
      </View>
    )
  }

  if (a.state === 'failed') {
    const on = wayOn(a, now)
    const why = whyFailed(a)
    /** Nothing is called failed before its approval ends. */
    const title = needsLastLook(a) ? ON_ITS_WAY.unsent.title : t`Didn’t go through`
    const reason = whyEarn(a.no ?? { code: why })
    const again = () => {
      const { does, coin, amount, all, down } = w
      // The next one takes this one's number while this one could still happen, so only one of the two ever does.
      writeEarn(id, {
        ...{ does, coin: coin.id, amount: fromUnits(BigInt(amount)), all, of: a.id },
        covers: down?.covers,
      })
      next(`/earn/${does}`)
    }
    return (
      <View
        {...{ sides }}
        state="stopped"
        done={0}
        big={title}
        says={[
          title !== reason && `${reason}.`,
          needsLastLook(a) ? t`Your money hasn’t moved.` : t`Your money didn’t move.`,
          a.no && fixEarn(a.no),
          now - a.at > TIME.retry && fullDate(a.at),
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {a.no?.detail && a.no.detail !== TODAY && <Details>{a.no.detail}</Details>}
        <Foot>
          {on ? (
            <>
              <Button onClick={again}>{t`Try again`}</Button>
              <TextButton onClick={onClose}>{t`Close`}</TextButton>
            </>
          ) : (
            <Button onClick={onClose}>{t`Close`}</Button>
          )}
        </Foot>
      </View>
    )
  }

  const seen = look(a, now, online)
  const { title, note } = ON_ITS_WAY[seen]
  const waits = ['offline', 'unsent', 'still'].includes(seen)
  return (
    <View
      {...{ sides }}
      state="moving"
      done={a.sent ? 0.66 : 0.33}
      big={waits ? title : many(w.amount, w.coin.id)}
      says={
        seen === 'still'
          ? t`Stellar hasn’t answered yet. Don’t do it again until we know. You can close this.`
          : note
      }
    >
      <Way
        steps={[t`Approved`, t`Handed to Stellar`, DID[w.does]]}
        done={a.sent ? 2 : 1}
        waits={['offline', 'unsent', 'away'].includes(seen)}
      />
      <Foot>
        <Button quiet disabled={seen === 'handing'} onClick={onClose}>{t`Close`}</Button>
      </Foot>
    </View>
  )
}
