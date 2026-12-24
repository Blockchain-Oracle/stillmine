/** The review before a payment, and what follows it: from the approval to its end, in one drawer. */

import { NETWORKS, TIME } from '@stillmine/core/config'
import {
  type Action,
  changesSoon,
  isRunning,
  look,
  needsHelper,
  type Reason,
  TODAY,
  type Way,
  type What,
  wayOn,
  whyFailed,
} from '@stillmine/core/flow'
import { PasskeyError } from '@stillmine/core/keys/passkey'
import { fromUnits } from '@stillmine/core/money'
import { isPaid } from '@stillmine/core/people'
import { time } from '@stillmine/core/read/view'
import { sentLately } from '@stillmine/core/send/check'
import { WouldFail } from '@stillmine/core/wallet'
import { ago, fixOf, ON_ITS_WAY, passkeyProblem, TWO_STEPS, WHY, whyOf } from '@stillmine/core/words'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../data.tsx'
import { AlertCircle, CheckCircle, ChevronRight, FaceId } from '../icons.tsx'
import { Button, Spinner } from '../parts.tsx'
import { useAroundWallet, useHome, useMoney, useNameOf, useNow, useSaved, useWallet } from './bindings.tsx'
import { useDraft, writeDraft, writeWho } from './draft.ts'
import { SheetTitle, useInside } from './frame.tsx'
import { itemPath } from './items.tsx'
import { leave } from './landing.ts'
import { exact, Fact, Facts, Logo, Step, type StepIs, sum, Thumb, Wrong } from './pieces.tsx'
import type { In } from './sheets.tsx'

/** The coin, or the collectible's picture. */
const Face = ({ what: w }: { what: What }) =>
  w.kind === 'give' ? <Thumb item={w.item} big /> : <Logo {...w.coin} big />

export function Review({ what, show, close, hold }: { what: What } & In) {
  const { wallet } = useAroundWallet()
  const { actions } = useWallet()
  const { data: home } = useHome()
  const { money } = useMoney()
  const who = useNameOf(what.to)
  const [, go] = useLocation()
  const { id, place } = useSaved()
  const d = useDraft(id)
  const [check, setCheck] = useState<'going' | 'ready' | 'unreachable'>('going')
  const [no, setNo] = useState<Reason>()
  const [problem, setProblem] = useState<string>()
  const [busy, setBusy] = useState(false)
  const now = useNow()
  const coin = what.kind === 'send' ? what : undefined
  const price = coin && home?.prices[coin.coin.id]?.usd
  const memo = coin?.memo
  // Only what was there when this opened. Once approved, this payment would find itself.
  const [opened] = useState(Date.now)
  const earlier = actions.filter((a) => a.at < opened)
  const rows = home?.history?.rows ?? []
  const lately = coin && sentLately(coin, earlier, rows, now)
  const never = !!memo && !!home?.history && !rows.some((r) => isPaid(r) && r.who === what.to)

  const explain = (e: unknown) => {
    if (e instanceof WouldFail) setNo(e.reason)
    else if (e instanceof PasskeyError) setProblem(passkeyProblem(e.problem, 'pay'))
    else {
      setCheck('unreachable')
      setProblem('Couldn’t reach Stellar. Nothing was sent.')
    }
  }
  const here = useRef(true)
  const ask = () => {
    setCheck('going')
    setProblem(undefined)
    wallet.prepare(what).then(
      () => here.current && setCheck('ready'),
      (e) => here.current && explain(e),
    )
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: once for each review
  useEffect(() => {
    here.current = true
    ask()
    return () => {
      here.current = false
    }
  }, [])

  const pay = async () => {
    setBusy(true)
    setProblem(undefined)
    hold(true)
    try {
      // The same dry run if it's fresh, a new one if they took their time.
      const id_ = await wallet.pay(await wallet.prepare(what))
      show({ kind: 'action', id: id_ })
      writeDraft(id)
      go('/')
    } catch (e) {
      explain(e)
    } finally {
      setBusy(false)
      hold(false)
    }
  }
  const worth = coin && price !== undefined && money(Number(fromUnits(BigInt(coin.amount))) * price)
  const note = no
    ? `${whyOf(no)}. Nothing was sent. ${fixOf(no) ?? ''}`
    : lately
      ? lately.running
        ? 'Already on its way, not confirmed yet. Send another?'
        : `You sent the same amount here ${ago(lately.at, now)}. Send it again?`
      : never
        ? 'First time here? Try a small amount first.'
        : undefined

  return (
    <>
      <Face what={what} />
      <SheetTitle>Send {sum(what)}</SheetTitle>
      <p className="wl-say empty:hidden">
        {[worth, place.friendbot && 'Test money'].filter(Boolean).join(' · ')}
      </p>
      {note && (
        <p role={no ? 'alert' : 'status'} className="wl-note">
          {note}
        </p>
      )}
      <Facts>
        <Fact name="To" whole={what.to}>
          {d.star ?? who}
          {coin?.opens && <small>A new address. This opens it.</small>}
        </Fact>
        {memo && (
          <Fact name="Memo">
            {memo.kind === 'hash' ? `${memo.value.slice(0, 8)}…${memo.value.slice(-8)}` : memo.value}
            {/* Some exchanges only read one of the two, so it's said, and can be changed. */}
            {memo.kind !== 'hash' && (
              <small>
                As {memo.kind === 'id' ? 'a number' : 'text'}
                {!d.fixed && !busy && (
                  <button
                    type="button"
                    className="wl-change"
                    onClick={() => {
                      close()
                      go('/send/memo')
                    }}
                  >
                    Change
                  </button>
                )}
              </small>
            )}
          </Fact>
        )}
        {!no && (
          <>
            <Fact name="Fee">
              {check === 'ready' ? 'None. We pay it.' : check === 'going' ? <Soon width={120} /> : '—'}
            </Fact>
            <Fact name="Arrives">In {needsHelper(what) ? 'about 15' : 'under 10'} seconds</Fact>
          </>
        )}
      </Facts>
      {no ? (
        <div className="wl-dock mt-2 pt-3">
          {no.code === 'renew' ? (
            <Button
              onClick={() => {
                close()
                go('/protection')
              }}
            >
              Renew it
            </Button>
          ) : (
            <Button onClick={() => (no.code === 'each-holder' ? show({ kind: 'pick' }) : close())}>
              {no.code === 'each-holder' ? 'Use another coin' : 'Go back'}
            </Button>
          )}
        </div>
      ) : (
        <div className="wl-both wl-dock">
          <Wrong>{problem}</Wrong>
          <Button quiet disabled={busy} onClick={close}>
            Cancel
          </Button>
          {check === 'unreachable' ? (
            <Button onClick={ask}>Try again</Button>
          ) : (
            <Button busy={busy} disabled={check !== 'ready'} onClick={pay}>
              {busy ? 'Waiting' : lately ? 'Send again' : 'Send'}
              {busy ? <span className="sr-only">for your passkey</span> : <FaceId size={20} />}
            </Button>
          )}
        </div>
      )}
    </>
  )
}

const Soon = ({ width }: { width: number }) => (
  <span
    role="status"
    aria-label="Checking"
    className="ghost ml-auto"
    style={{ width, height: 16, marginTop: 4 }}
  />
)

export const Badge = ({ asks, children }: { asks?: boolean; children: ReactNode }) => (
  <span className="wl-badge" data-asks={asks || undefined}>
    {children}
  </span>
)

/** Each step's words change as it happens. Nothing says "sent" before Stellar has it. */
function stepsOf(a: Action, waits: boolean): [string, StepIs][] {
  const done = a.state === 'done'
  const left = done || a.state === 'halfway'
  const first: [string, StepIs] =
    a.sent || left
      ? ['Sent to Stellar', 'done']
      : waits
        ? ['Not sent yet', 'stopped']
        : ['Sending to Stellar', 'now']
  if (!a.job.onward)
    return [
      ['Approved', 'done'],
      first,
      done ? ['Confirmed', 'done'] : ['Confirming', a.sent ? 'now' : 'later'],
    ]
  const home = a.back || a.way === 'back'
  const last: [string, StepIs] = done
    ? [home ? 'Back in your wallet' : 'They have it', 'done']
    : a.stuck
      ? ['They didn’t take it', 'stopped']
      : [home ? 'Bringing it back' : 'Handing it to them', left ? 'now' : 'later']
  const leaving: [string, StepIs] = left
    ? ['Left your wallet', 'done']
    : a.sent
      ? ['Leaving your wallet', 'now']
      : first
  return [['Approved', 'done'], leaving, last]
}

/** From the approval to its end, in one place. The coin leaves when Stellar says it has gone, never before. */
export function Following({ id, close, hold }: { id: string } & In) {
  const { wallet } = useAroundWallet()
  const { id: mine } = useSaved()
  const [, go] = useLocation()
  const { actions } = useWallet()
  const a = actions.find((x) => x.id === id)
  const who = useNameOf(a?.what.to ?? '')
  const now = useNow(500)
  const { online } = useAround()
  const inside = useInside()
  const logo = useRef<HTMLSpanElement>(null)
  const hasLeft = a?.state === 'done' || a?.state === 'halfway'
  const was = useRef(hasLeft)
  const [busy, setBusy] = useState<Way | 'again'>()
  const [problem, setProblem] = useState<string>()
  // Under a second. If it takes longer the drawer may close: this device keeps trying by itself.
  const stay = !!a && look(a, now, online) === 'handing'

  useEffect(() => {
    hold(stay)
    return () => hold(false)
  }, [stay, hold])
  // Read before the tick takes the coin's place.
  const [gone, setGone] = useState(hasLeft)
  useEffect(() => {
    if (!hasLeft || gone) return
    const coin = logo.current?.firstElementChild
    if (!was.current && inside && coin) leave(inside, coin as HTMLElement)
    setGone(true)
  }, [hasLeft, gone, inside])

  if (!a) return null
  const { what } = a
  const seen = look(a, now, online)
  const { title, note: usual } = ON_ITS_WAY[seen]
  const note = a.job.onward && (seen === 'waiting' || seen === 'confirming') ? TWO_STEPS : usual
  const failed = a.state === 'failed'
  const on = wayOn(a, now)
  const soon = changesSoon(a)
  const fix = (on === 'change' || a.no?.code === 'limit') && a.no && fixOf(a.no)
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
            ? `${whyOf(e.reason)}. Nothing was sent. ${fixOf(e.reason) ?? ''}`
            : 'Couldn’t reach Stellar. Try again.',
      )
    }
    setBusy(undefined)
  }
  const refill = () => {
    close()
    if (what.kind === 'give') return go(itemPath(what.item))
    writeWho(mine, what.to, {
      ...{ amount: fromUnits(BigInt(what.amount)), coin: what.coin.id, item: undefined },
      ...(what.memo && { memo: what.memo.value, kind: what.memo.kind }),
    })
    go('/send/amount')
  }
  const left =
    what.kind === 'send' && (a.end?.balances ?? a.mid?.balances)?.find((b) => b.id === what.coin.id)
  const homeward = a.state === 'halfway' && a.way === 'back'
  const heading = failed
    ? title
    : seen === 'done'
      ? a.back
        ? 'It came back'
        : `Sent ${sum(what)}`
      : homeward
        ? 'Bringing it back'
        : title === 'Sending'
          ? `Sending ${sum(what)}`
          : title

  return (
    <>
      {failed || a.stuck ? (
        <Badge asks>
          <AlertCircle size={26} />
        </Badge>
      ) : gone && a.state === 'done' ? (
        <Badge>
          <CheckCircle size={26} />
        </Badge>
      ) : gone ? (
        <Badge>
          <Spinner size={26} />
        </Badge>
      ) : (
        <span ref={logo}>
          <Face what={what} />
        </span>
      )}
      <div role="status">
        <SheetTitle>{heading}</SheetTitle>
        <p className="wl-say">
          {failed
            ? what.kind === 'give'
              ? 'It didn’t move.'
              : a.final
                ? 'Your money didn’t move.'
                : 'Your money hasn’t moved.'
            : a.back
              ? `${who} didn’t take it. Your ${sum(what)} is back.`
              : homeward
                ? `${sum(what)}, to your wallet`
                : `To ${who}${heading.includes(sum(what)) ? '' : `, ${sum(what)}`}`}
        </p>
      </div>
      {failed ? (
        <Facts>
          <Fact name="Why">
            {a.no ? whyOf(a.no) : WHY[whyFailed(a)]}
            {soon ? <small>You can change it in two minutes.</small> : fix && <small>{fix}</small>}
          </Fact>
          <Fact name="You tried to send">{sum(what)}</Fact>
          <Fact name="To">{who}</Fact>
          {now - a.at > TIME.retry && <Fact name="When">{fullDate(a.at)}</Fact>}
        </Facts>
      ) : a.stuck ? null : (
        <ol className="wl-steps">
          {stepsOf(a, seen === 'offline' || seen === 'unsent').map(([name, is], n) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the same three steps, whatever they say
            <Step key={n} is={is}>
              {name}
            </Step>
          ))}
        </ol>
      )}
      {!failed && (
        <p className={a.stuck ? 'wl-say' : 'wl-say min-h-12'}>
          {a.state === 'done'
            ? left &&
              what.kind === 'send' &&
              !a.back &&
              `You have ${exact(left.units)} ${what.coin.code} left.`
            : note}
        </p>
      )}
      {(a.stuck?.detail ?? a.no?.detail) && a.no?.detail !== TODAY && a.state !== 'done' && (
        <details className="wl-more">
          <summary>
            <ChevronRight size={16} />
            See details
          </summary>
          <p>{a.stuck?.detail ?? a.no?.detail}</p>
        </details>
      )}
      {a.stuck ? (
        <div className="wl-both wl-dock">
          <Wrong>{problem}</Wrong>
          <Button
            quiet
            busy={busy === 'finish'}
            disabled={!!busy || !online}
            onClick={() => doing('finish', () => wallet.choose(a, 'finish'))}
          >
            Finish it
          </Button>
          <Button
            busy={busy === 'back'}
            disabled={!!busy || !online}
            onClick={() => doing('back', () => wallet.choose(a, 'back'))}
          >
            Bring it back
          </Button>
        </div>
      ) : on ? (
        <div className="wl-both wl-dock">
          <Wrong>{problem}</Wrong>
          <Button quiet disabled={!!busy} onClick={close}>
            Close
          </Button>
          <Button
            busy={!!busy}
            onClick={on === 'retry' ? () => doing('again', () => wallet.retry(a)) : refill}
          >
            {on === 'retry' ? 'Try again' : on === 'again' ? 'Send again' : 'Change it'}
          </Button>
        </div>
      ) : (
        <div className="wl-dock mt-2 grid gap-2 pt-3">
          <Button quiet={isRunning(a)} disabled={stay} onClick={close}>
            {a.state === 'done' ? 'Done' : 'Close'}
          </Button>
          {a.end?.hash && <Public network={a.network} hash={a.end.hash} />}
        </div>
      )}
    </>
  )
}

export const fullDate = (at: number) =>
  `${new Date(at).toLocaleDateString('en-US', { dateStyle: 'medium' })}, ${time(at)}`

export const recordOf = (network: Action['network'], hash: string) =>
  `${NETWORKS[network].explorer}/tx/${hash}`
const Public = ({ network, hash }: { network: Action['network']; hash: string }) => (
  <a
    href={recordOf(network, hash)}
    target="_blank"
    rel="noreferrer"
    className="wl-text grid place-items-center"
  >
    See the public record
  </a>
)
