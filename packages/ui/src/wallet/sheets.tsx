/** Everything that opens in the drawer: the review and what follows it, a receipt, a coin, the account. */
import { NETWORKS, TIME, USDC } from '@stillmine/core/config'
import { type Action, isRunning, look, type Reason, type Send, wayOn, whyFailed } from '@stillmine/core/flow'
import { PasskeyError } from '@stillmine/core/keys/passkey'
import { fromUnits, toUnits } from '@stillmine/core/money'
import { cameIn } from '@stillmine/core/read/arrivals'
import { holdings } from '@stillmine/core/read/holdings'
import type { Row } from '@stillmine/core/read/rows'
import { time } from '@stillmine/core/read/view'
import { sentLately } from '@stillmine/core/send/check'
import { WouldFail } from '@stillmine/core/wallet'
import { ago, called, FIX, ON_ITS_WAY, passkeyProblem, short, WHY } from '@stillmine/core/words'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../data.tsx'
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle,
  ChevronRight,
  FaceId,
  Lock,
  Plus,
  ShieldTick,
} from '../icons.tsx'
import { Button } from '../parts.tsx'
import { useAroundWallet, useHome, useNow, useSaved, useWallet } from './bindings.tsx'
import { writeDraft } from './draft.ts'
import { SheetTitle, useInside } from './frame.tsx'
import { leave } from './landing.ts'
import {
  CopyButton,
  dollars,
  exact,
  Fact,
  Facts,
  Logo,
  Step,
  type StepIs,
  TextButton,
  Wrong,
} from './pieces.tsx'
import { markOf, named, SAYS } from './rows.tsx'

export type Showing =
  | { kind: 'review'; what: Send }
  | { kind: 'action'; id: string }
  | { kind: 'receipt'; row: Row }
  | { kind: 'coin'; id: string }
  | { kind: 'pick' }
  | { kind: 'account' }

interface In {
  show: (s: Showing) => void
  close: () => void
  /** Keeps the drawer open while closing it would lose something. */
  hold: (held: boolean) => void
}

export function SheetFor({ showing: s, ...p }: { showing: Showing } & In) {
  switch (s.kind) {
    case 'review':
      return <Review what={s.what} {...p} />
    case 'action':
      return <Following id={s.id} {...p} />
    case 'receipt':
      return <Receipt row={s.row} {...p} />
    case 'coin':
      return <CoinSheet id={s.id} {...p} />
    case 'pick':
      return <Pick {...p} />
    case 'account':
      return <Account {...p} />
  }
}

const sum = (w: Send) => `${exact(w.amount)} ${w.coin.code}`

function Review({ what, show, close, hold }: { what: Send } & In) {
  const { wallet } = useAroundWallet()
  const { actions } = useWallet()
  const { data: home } = useHome()
  const [, go] = useLocation()
  const { owner, place } = useSaved()
  const [check, setCheck] = useState<'going' | 'ready' | 'unreachable'>('going')
  const [no, setNo] = useState<Reason>()
  const [problem, setProblem] = useState<string>()
  const [busy, setBusy] = useState(false)
  const now = useNow()
  const price = home?.prices[what.coin.id]?.usd
  // Only what was there when this opened. Once approved, this payment would find itself.
  const [opened] = useState(Date.now)
  const earlier = actions.filter((a) => a.at < opened)
  const lately = sentLately(what, earlier, home?.history?.rows ?? [], now)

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
      const id = await wallet.pay(await wallet.prepare(what))
      show({ kind: 'action', id })
      writeDraft(owner)
      go('/')
    } catch (e) {
      explain(e)
    } finally {
      setBusy(false)
      hold(false)
    }
  }

  return (
    <>
      <Logo {...what.coin} big />
      <SheetTitle>Send {sum(what)}</SheetTitle>
      <p className="wl-say empty:hidden">
        {[
          price !== undefined && dollars(Number(fromUnits(BigInt(what.amount))) * price),
          place.friendbot && 'Test money',
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      {no ? (
        <p role="alert" className="wl-note">
          {WHY[no.code]}. Nothing was sent. {FIX[no.code]}
        </p>
      ) : (
        lately && (
          <p role="status" className="wl-note">
            {lately.running
              ? 'Already on its way, not confirmed yet. Send another?'
              : `You sent the same amount here ${ago(lately.at, now)}. Send it again?`}
          </p>
        )
      )}
      <Facts>
        <Fact name="To" whole={what.to}>
          {called(what.to)}
          {what.opens && <small>A new address. This opens it.</small>}
        </Fact>
        {!no && (
          <>
            <Fact name="Fee">
              {check === 'ready' ? 'None. We pay it.' : check === 'going' ? <Soon width={120} /> : '—'}
            </Fact>
            <Fact name="Arrives">In under 10 seconds</Fact>
          </>
        )}
      </Facts>
      {no ? (
        <div className="wl-dock mt-2 pt-3">
          <Button onClick={close}>Go back</Button>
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

const Badge = ({ asks, children }: { asks?: boolean; children: ReactNode }) => (
  <span className="wl-badge" data-asks={asks || undefined}>
    {children}
  </span>
)

/** From the approval to its end, in one place. The coin leaves when Stellar says it has gone, never before. */
function Following({ id, close, hold }: { id: string } & In) {
  const { wallet } = useAroundWallet()
  const { owner } = useSaved()
  const [, go] = useLocation()
  const { actions } = useWallet()
  const a = actions.find((x) => x.id === id)
  const now = useNow(500)
  const { online } = useAround()
  const inside = useInside()
  const logo = useRef<HTMLSpanElement>(null)
  const was = useRef(a?.state)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  // Under a second. If it takes longer the drawer may close: this device keeps trying by itself.
  const stay = !!a && look(a, now, online) === 'handing'

  useEffect(() => {
    hold(stay)
    return () => hold(false)
  }, [stay, hold])
  // Read before the tick takes the coin's place.
  const [gone, setGone] = useState(a?.state === 'done')
  useEffect(() => {
    if (a?.state !== 'done' || gone) return
    const coin = logo.current?.firstElementChild
    if (was.current !== 'done' && inside && coin) leave(inside, coin as HTMLElement)
    setGone(true)
  }, [a?.state, gone, inside])

  if (!a) return null
  const seen = look(a, now, online)
  const { title, note } = ON_ITS_WAY[seen]
  const failed = a.state === 'failed'
  const on = wayOn(a, now)
  const again = async () => {
    setBusy(true)
    setProblem(undefined)
    try {
      await wallet.retry(a)
    } catch (e) {
      setProblem(
        e instanceof PasskeyError
          ? passkeyProblem(e.problem, 'pay')
          : e instanceof WouldFail
            ? `${WHY[e.reason.code]}. Nothing was sent. ${FIX[e.reason.code] ?? ''}`
            : 'Couldn’t reach Stellar. Try again.',
      )
    }
    setBusy(false)
  }
  const refill = () => {
    writeDraft(owner, { to: a.what.to, amount: fromUnits(BigInt(a.what.amount)), coin: a.what.coin.id })
    close()
    go('/send/amount')
  }
  // Each step's words change as it happens. Nothing says "sent" before Stellar has it.
  const stuck = seen === 'offline' || seen === 'unsent'
  const steps: [string, StepIs][] = [
    ['Approved', 'done'],
    a.sent || a.state === 'done'
      ? ['Sent to Stellar', 'done']
      : stuck
        ? ['Not sent yet', 'stopped']
        : ['Sending to Stellar', 'now'],
    a.state === 'done' ? ['Confirmed', 'done'] : ['Confirming', a.sent ? 'now' : 'later'],
  ]
  const left = a.end?.balances?.find((b) => b.id === a.what.coin.id)

  return (
    <>
      {failed ? (
        <Badge asks>
          <AlertCircle size={26} />
        </Badge>
      ) : gone ? (
        <Badge>
          <CheckCircle size={26} />
        </Badge>
      ) : (
        <span ref={logo}>
          <Logo {...a.what.coin} big />
        </span>
      )}
      <div role="status">
        <SheetTitle>
          {seen === 'done' ? `Sent ${sum(a.what)}` : title === 'Sending' ? `Sending ${sum(a.what)}` : title}
        </SheetTitle>
        <p className="wl-say">
          {failed ? 'Your money didn’t move.' : `To ${short(a.what.to)}`}
          {title !== 'Sending' && !failed && seen !== 'done' && `, ${sum(a.what)}`}
        </p>
      </div>
      {failed ? (
        <Facts>
          <Fact name="Why">
            {WHY[whyFailed(a)]}
            {on === 'change' && <small>{FIX[whyFailed(a)]}</small>}
          </Fact>
          <Fact name="You tried to send">{sum(a.what)}</Fact>
          <Fact name="To">{called(a.what.to)}</Fact>
          {now - a.at > TIME.retry && <Fact name="When">{fullDate(a.at)}</Fact>}
        </Facts>
      ) : (
        <ol className="wl-steps">
          {steps.map(([name, is], n) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the same three steps, whatever they say
            <Step key={n} is={is}>
              {name}
            </Step>
          ))}
        </ol>
      )}
      {!failed && (
        <p className="wl-say min-h-12">
          {a.state === 'done' ? left && `You have ${exact(left.units)} ${a.what.coin.code} left.` : note}
        </p>
      )}
      {a.no?.detail && a.state !== 'done' && (
        <details className="wl-more">
          <summary>
            <ChevronRight size={16} />
            See details
          </summary>
          <p>{a.no.detail}</p>
        </details>
      )}
      {on ? (
        <div className="wl-both wl-dock">
          <Wrong>{problem}</Wrong>
          <Button quiet disabled={busy} onClick={close}>
            Close
          </Button>
          <Button busy={busy} onClick={on === 'retry' ? again : refill}>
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

const fullDate = (at: number) =>
  `${new Date(at).toLocaleDateString('en-US', { dateStyle: 'medium' })}, ${time(at)}`

const Public = ({ network, hash }: { network: Action['network']; hash: string }) => (
  <a
    href={`${NETWORKS[network].explorer}/tx/${hash}`}
    target="_blank"
    rel="noreferrer"
    className="wl-text grid place-items-center"
  >
    See the public record
  </a>
)

function Receipt({ row: r, close }: { row: Row } & In) {
  const { owner, network, place } = useSaved()
  const [, go] = useLocation()
  const came = cameIn(r)
  const amount = r.amount && Number(r.amount) > 0 ? `${exact(toUnits(r.amount))} ${r.coin?.code}` : undefined
  const again = () => {
    writeDraft(owner, { to: r.who, amount: fromUnits(toUnits(r.amount ?? '0')), coin: r.coin?.id })
    close()
    go('/send/amount')
  }
  return (
    <>
      {r.coin && amount ? <Logo {...r.coin} big /> : <Badge>{markOf(r, 26)}</Badge>}
      <SheetTitle>
        {amount && r.kind === 'opened'
          ? `Received ${amount}`
          : amount
            ? `${SAYS[r.kind]} ${amount}`
            : named(r)}
      </SheetTitle>
      <p className="wl-say">{fullDate(r.at)}</p>
      <Facts>
        {r.who && (
          <Fact name={came ? 'From' : 'To'} whole={r.who}>
            {called(r.who)}
          </Fact>
        )}
        {r.kind === 'opened' && <Fact name="What it did">Opened this wallet</Fact>}
        {r.kind === 'protected' && <Fact name="What it did">Only your passkey can move this money</Fact>}
        <Fact name="Status">
          Final on Stellar
          {place.friendbot && <small>Test money</small>}
        </Fact>
      </Facts>
      <div className="wl-dock mt-2 grid gap-2 pt-3">
        {r.kind === 'sent' && r.who && amount ? (
          <Button quiet onClick={again}>
            Send again
          </Button>
        ) : (
          <Button quiet onClick={close}>
            Close
          </Button>
        )}
        <Public network={network} hash={r.hash} />
      </div>
    </>
  )
}

/** A coin's essentials, until it has its own page. */
function CoinSheet({ id, close }: { id: string } & In) {
  const { owner } = useSaved()
  const { actions } = useWallet()
  const { data: home } = useHome()
  const { online } = useAround()
  const [, go] = useLocation()
  const h = home && holdings(home, actions).find((x) => x.id === id)
  if (!h) return null
  const price = home.prices[id]?.usd
  const kept = h.units - h.free - h.leaving
  const circle = Object.values(USDC).some((known) => known === h.id)
  const send = () => {
    writeDraft(owner, { coin: id, amount: '' })
    close()
    go('/send')
  }
  return (
    <>
      <Logo id={h.id} code={h.code} big />
      <SheetTitle>
        {exact(h.units)} {h.code}
      </SheetTitle>
      {h.name !== h.code && <p className="wl-say">{h.name}</p>}
      <Facts>
        <Fact name="Worth">{h.usd === undefined ? '—' : dollars(h.usd)}</Fact>
        <Fact name={`1 ${h.code}`}>
          {price === undefined ? '—' : `$${price.toFixed(price < 1 ? 4 : 2)}`}
          {!!h.day && (
            <small>
              {h.day < 0 ? 'Down' : 'Up'} {Math.abs(h.day * 100).toFixed(1)}% in 24h
            </small>
          )}
        </Fact>
        {h.leaving > 0n && (
          <Fact name="On its way out">
            {exact(h.leaving)} {h.code}
          </Fact>
        )}
        {kept > 0n && (
          <Fact name="You can send">
            {exact(h.free)} {h.code}
            <small>
              {exact(kept)} {h.code} stays to keep the wallet working
            </small>
          </Fact>
        )}
        {h.issuer && (
          <Fact name="Made by" whole={h.issuer}>
            {circle ? 'Circle' : short(h.issuer)}
          </Fact>
        )}
      </Facts>
      <div className="wl-both wl-dock">
        <Button disabled={h.free === 0n || !online} onClick={send}>
          <ArrowUp size={20} /> Send
        </Button>
        <Button quiet={h.free > 0n} onClick={() => [close(), go('/receive')]}>
          <ArrowDown size={20} /> Receive
        </Button>
      </div>
    </>
  )
}

function Pick({ close }: In) {
  const { owner } = useSaved()
  const { actions } = useWallet()
  const { data: home } = useHome()
  const list = home ? holdings(home, actions).filter((h) => h.free > 0n) : []
  return (
    <>
      <SheetTitle>Send which coin?</SheetTitle>
      <ul className="mt-3">
        {list.map((h) => (
          <li key={h.id}>
            <button
              type="button"
              className="wl-row"
              onClick={() => {
                writeDraft(owner, { coin: h.id, amount: '' })
                close()
              }}
            >
              <Logo id={h.id} code={h.code} />
              <span className="wl-name">
                {h.name}
                <small>
                  {exact(h.free)} {h.code} to spend
                </small>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}

function Account({ close }: In) {
  const { wallet } = useAroundWallet()
  const { name, owner, place } = useSaved()
  const { data: home } = useHome()
  const [, go] = useLocation()
  const to = (page: string) => {
    close()
    go(page)
  }
  return (
    <>
      <SheetTitle>{name}</SheetTitle>
      <Facts>
        <Fact name="Address" whole={owner}>
          {short(owner)}
        </Fact>
        <Fact name="Network">{place.friendbot ? 'Test network' : 'Stellar'}</Fact>
      </Facts>
      <ul>
        <li>
          <button type="button" className="wl-row" onClick={() => to('/protection')}>
            <span className="wl-mark">{home?.oldKey ? <Lock size={22} /> : <ShieldTick size={22} />}</span>
            <span className="wl-name">
              Protection
              <small>{!home ? ' ' : home.oldKey ? 'Your old key still works' : 'Backup, devices'}</small>
            </span>
            <ChevronRight size={20} />
          </button>
        </li>
        <li>
          <button type="button" className="wl-row" onClick={() => to('/protection/coin')}>
            <span className="wl-mark">
              <Plus size={22} />
            </span>
            <span className="wl-name">Add a coin</span>
            <ChevronRight size={20} />
          </button>
        </li>
      </ul>
      <div className="mt-2 grid gap-2 pt-3">
        <CopyButton text={owner} />
        <a
          href={`${place.explorer}/account/${owner}`}
          target="_blank"
          rel="noreferrer"
          className="wl-text grid place-items-center"
        >
          See the public record
        </a>
        <TextButton onClick={() => to('/bring')}>Use another Stellar address</TextButton>
        <TextButton
          onClick={() => {
            close()
            void wallet.lock()
          }}
        >
          Lock now
        </TextButton>
      </div>
    </>
  )
}
