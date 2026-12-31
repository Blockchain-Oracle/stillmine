/**
 * From the yes to the end, in the same drawer. The coin on the line is where the money really is. Once Stellar has it,
 * the receipt prints. When it doesn't go through, it says where the money is and what to press.
 */
import { t } from '@lingui/core/macro'
import { minuteOf, TIME } from '@stillmine/core/config'
import {
  type Action,
  type Look,
  look,
  needsLastLook,
  paidTo,
  TODAY,
  type Way,
  wayOn,
  whyFailed,
} from '@stillmine/core/flow'
import { PasskeyError } from '@stillmine/core/keys/passkey'
import { fromUnits } from '@stillmine/core/money'
import { ltr } from '@stillmine/core/say'
import { WouldFail } from '@stillmine/core/wallet'
import { fixOf, ON_ITS_WAY, passkeyProblem, short, WHY, whyOf } from '@stillmine/core/words'
import { twoSteps } from '@stillmine/core/words/more'
import { useEffect, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useNameOf, useNow, useSaved, useWallet } from '../bindings.tsx'
import { withMemo, writeWho } from '../draft.ts'
import { useWhileHere } from '../frame.tsx'
import { itemPath } from '../items.ts'
import { useWorth } from '../pay/payee.ts'
import { exact, fullDate, itemName, sum } from '../pieces.tsx'
import { Details, memoSaid, TextButton, Thumb } from '../pieces-more.tsx'
import type { Shown } from '../sheet.tsx'
import { Foot } from '../swap/deal.tsx'
import { Lost, useTap, View } from '../swap/going.tsx'
import { usualName } from './check.tsx'
import { Ends } from './ends.tsx'
import { JustMade } from './link.tsx'
import { Paper, Said } from './paper.tsx'
import { aCoin, anItem, between, Portrait } from './portrait.tsx'
import { proof, saidOf } from './receipt.tsx'
import { ShareReceipt } from './share.tsx'

/** How long the coin stands where it landed before the paper comes, in milliseconds. */
const LANDS = 1_500
/** While nothing is wrong, it says what's being made. */
const MAKING: readonly Look[] = ['handing', 'waiting', 'confirming', 'slow']

/** What the drawer shows about one payment, whichever page it's over. */
export function usePaying(id: string | undefined, onClose: () => void): Shown | undefined {
  const { wallet } = useAroundWallet()
  const { actions } = useWallet()
  const a = id ? actions.find((x) => x.id === id) : undefined
  // After a reload, what this device saved takes a moment longer than the page.
  const [looked, setLooked] = useState(false)
  useEffect(() => {
    if (id) void wallet.catchUp().then(() => setLooked(true))
  }, [wallet, id])
  const over = a?.state === 'done' && !a.back
  /** They watched it go. One that's opened later is simply there. */
  const [watched, setWatched] = useState(false)
  if (a && !over && !watched) setWatched(true)
  const [landed, setLanded] = useState(false)
  useEffect(() => {
    if (!over || !watched) return
    const soon = setTimeout(() => setLanded(true), LANDS)
    return () => clearTimeout(soon)
  }, [over, watched])
  useTap(over)

  if (!id) return undefined
  if (!a)
    return {
      ...{ name: t`Pay`, view: 'deal' },
      children: looked ? <Lost onClose={onClose} /> : <div className="ck ck-waits" />,
    }
  if (a.job.link && a.state === 'done')
    return { name: t`By link`, view: 'link', children: <JustMade of={a} onClose={onClose} /> }
  if (over && (!watched || landed))
    return {
      ...{ name: t`Receipt`, view: 'paper' },
      children: <Printed of={a} prints={watched} onClose={onClose} />,
    }
  return {
    ...{ name: a.job.link ? t`Send with a link` : a.what.kind === 'give' ? t`Send` : t`Pay`, view: 'deal' },
    children: <OnItsWay key={a.id} a={a} onClose={onClose} />,
  }
}

function OnItsWay({ a, onClose }: { a: Action; onClose: () => void }) {
  const { wallet } = useAroundWallet()
  const { id: mine, owner, name: me } = useSaved()
  const here = useWhileHere()
  const [, go] = useLocation()
  const to = paidTo(a.what)
  const who = useNameOf(to)
  const now = useNow(500)
  const { online } = useAround()
  const [busy, setBusy] = useState<Way | 'again'>()
  const [problem, setProblem] = useState<string>()

  const { what } = a
  const link = what.kind === 'send' && a.job.link
  const seen = look(a, now, online)
  const amount = sum(what)
  const sides = between(
    { of: owner, name: me },
    link ? {} : { of: to, name: usualName(who, to) },
    what.kind === 'give' ? anItem(what.item) : aCoin(what.kind === 'send' ? what.coin.id : ''),
  )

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
    if (what.kind !== 'send') return
    writeWho(mine, link ? '' : to, {
      ...{ amount: fromUnits(BigInt(what.amount)), coin: what.coin.id, item: undefined },
      ...withMemo(what.memo),
      ...(link && { link: Math.round((link.until - minuteOf(a.at)) / 1_440) }),
    })
    go('/send/amount', { replace: true })
  }
  const detail = a.state !== 'done' && a.no?.detail !== TODAY && (a.stuck?.detail ?? a.no?.detail)
  const details = detail && <Details>{detail}</Details>

  // It came back: they didn't take it.
  if (a.state === 'done' && a.back)
    return (
      <View
        {...{ sides }}
        state="stopped"
        done={0}
        big={t`${who} didn’t take it`}
        says={[
          t`${amount} is back in your wallet.`,
          a.no?.code === 'not-accepted' && t`Ask them which coin they take.`,
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <Foot>
          <Button onClick={onClose}>{t`Done`}</Button>
        </Foot>
      </View>
    )

  if (a.state === 'failed') {
    const on = wayOn(a, now)
    /** Our server never sent it, but the approval still works for a moment. Nothing is called failed before that ends. */
    const open = needsLastLook(a)
    const fix = (on === 'change' || a.no?.code === 'limit') && a.no && fixOf(a.no)
    return (
      <View
        {...{ sides }}
        state="stopped"
        done={0}
        big={!open ? t`Didn’t go through` : on === 'retry' ? ON_ITS_WAY.unsent.title : ON_ITS_WAY.still.title}
        says={[
          `${a.no ? whyOf(a.no) : WHY[whyFailed(a)]}.`,
          what.kind === 'give'
            ? t`It didn’t move.`
            : !open
              ? t`Your money didn’t move.`
              : on === 'retry'
                ? t`Your money hasn’t moved.`
                : t`Your money hasn’t moved. We’ll know in two minutes.`,
          fix,
          now - a.at > TIME.retry && fullDate(a.at),
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {details}
        <Foot wrong={problem}>
          {on ? (
            <>
              <Button
                busy={!!busy}
                onClick={on === 'retry' ? () => doing('again', () => wallet.retry(a, here())) : refill}
              >
                {on === 'retry' ? t`Try again` : on === 'again' ? t`Pay again` : t`Change it`}
              </Button>
              <TextButton disabled={!!busy} onClick={onClose}>{t`Close`}</TextButton>
            </>
          ) : (
            <Button onClick={onClose}>{t`Close`}</Button>
          )}
        </Foot>
      </View>
    )
  }

  if (a.stuck)
    return (
      <View
        {...{ sides }}
        state="stopped"
        done={0.5}
        big={ON_ITS_WAY.stuck.title}
        says={[
          `${whyOf(a.stuck)}.`,
          // Our server and this device have both tried. From there only their passkey can move it.
          a.byHand ? t`It’s still yours. Your passkey brings it back.` : ON_ITS_WAY.stuck.note,
        ].join(' ')}
      >
        {details}
        <Foot wrong={problem}>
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
        </Foot>
      </View>
    )

  const over = a.state === 'done'
  const homeward = a.state === 'halfway' && a.way === 'back'
  const half = a.state === 'halfway'
  const { title, note } = ON_ITS_WAY[seen]
  const fine = MAKING.includes(seen)
  return (
    <View
      {...{ sides }}
      state={over ? 'done' : 'moving'}
      // Nothing counts as there before Stellar has it.
      done={over ? 1 : homeward ? 0.3 : half ? 0.72 : a.sent ? 0.5 : 0.14}
      big={over || (fine && !homeward) ? amount : homeward ? t`Bringing it back` : title}
      good={over}
      says={
        over
          ? t`Arrived`
          : link && fine
            ? t`Making your link. ${note ?? ''}`
            : a.job.onward && (seen === 'waiting' || seen === 'confirming')
              ? twoSteps()
              : note
      }
    >
      <Foot>
        {/* Under a second. If it takes longer they may go: this device keeps trying by itself. */}
        <Button quiet disabled={seen === 'handing' || over} onClick={onClose}>
          {t`Close`}
        </Button>
      </Foot>
    </View>
  )
}

/** What's known the moment it lands, before the history has it. */
function Printed({ of: a, prints, onClose }: { of: Action; prints: boolean; onClose: () => void }) {
  const { what } = a
  const to = paidTo(what)
  const who = useNameOf(to)
  const worth = useWorth()
  const coin = what.kind === 'send' ? what : undefined
  const left = coin && a.end?.balances?.find((b) => b.id === coin.coin.id)
  const name = usualName(who, to)
  const big = coin ? ltr(`−${sum(coin)}`) : what.kind === 'give' ? itemName(what.item) : ''
  const title = what.kind === 'give' ? t`Sent to ${who}` : t`You paid ${who}`
  const code = a.end?.hash ? { network: a.network, hash: a.end.hash } : undefined
  return (
    <div className="ck">
      <Paper
        mark={what.kind === 'give' ? <Thumb item={what.item} /> : <Portrait of={to} name={name} size={76} />}
        says={title}
        {...{ big, prints, code }}
        coin={coin?.coin.id}
        tone={coin && 'out'}
        under={coin && worth(coin)}
      >
        <Said name={t`When`}>{fullDate(a.at)}</Said>
        <Said name={t`To`}>
          <Ends of={to} />
        </Said>
        {coin?.memo && <Said name={t`Memo`}>{memoSaid(coin.memo)}</Said>}
        <Said name={t`Fee`}>{t`None`}</Said>
        {left && coin && (
          <Said name={t`You have left`}>{ltr(`${exact(left.units)}\u00a0${coin.coin.code}`)}</Said>
        )}
      </Paper>
      <Foot>
        <div className="sc-two">
          {code && (
            <ShareReceipt
              of={{
                ...{ ...code, who: to, name, big, title, owner: a.owner, at: a.at, came: false },
                ...{ under: coin && worth(coin), proof: proof() },
                lines: [
                  [t`When`, fullDate(a.at)],
                  [t`To`, short(to)],
                  ...(coin?.memo ? [[t`Memo`, memoSaid(coin.memo)] as const] : []),
                  [t`Fee`, t`None`],
                ],
              }}
              said={saidOf(title, big, a.at)}
            />
          )}
          <Button onClick={onClose}>{t`Done`}</Button>
        </div>
      </Foot>
    </div>
  )
}
