/**
 * What follows a touch, on the phone that pays: one drawer over the two hands, from the amount to the receipt. What the
 * other one asked for is already in it. Anything that isn't a plain payment between two people goes to the page a link
 * opens, which knows what to say about it.
 */
import { t } from '@lingui/core/macro'
import type { What } from '@stillmine/core/flow'
import { fromUnits } from '@stillmine/core/money'
import { isPaid } from '@stillmine/core/people'
import type { Link } from '@stillmine/core/people/links'
import type { SendProblem } from '@stillmine/core/send/check'
import { sendProblem } from '@stillmine/core/words'
import { useEffect, useState } from 'react'
import { useAround } from '../../data.tsx'
import { Caret } from '../../icons/bold.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useHide, useHome, useWallet } from '../bindings.tsx'
import { useCash } from '../cash.ts'
import { type Draft, draftFor, withMemo } from '../draft.ts'
import { Face } from '../face.tsx'
import { openAsk } from '../link.ts'
import { Figure, Parts, Worth } from '../pay/figure.tsx'
import { Keys } from '../pay/keys.tsx'
import { roundly, usePayee, useStranger, useWritten } from '../pay/payee.ts'
import { useKeys } from '../pay/typed.tsx'
import { brief, codeOf } from '../pieces.tsx'
import { Checked, usualName } from '../send/check.tsx'
import { Coins } from '../send/choose.tsx'
import { Ends } from '../send/ends.tsx'
import { usePaying } from '../send/going.tsx'
import { Sheet, type Shown } from '../sheet.tsx'
import { Foot } from '../swap/deal.tsx'
import { Coin } from '../swap/note.tsx'
import { follow } from './open.ts'
import '../swap/swap.css'
import '../send/send.css'

export type Asks = Extract<Link, { kind: 'ask' }>
/** Put right here, by another number or another coin. */
const NUMBER: readonly SendProblem[] = [
  ...(['no-amount', 'bad-amount', 'too-much', 'kept-back'] as const),
  ...(['on-its-way', 'opens-with-more', 'needs-xlm'] as const),
]
const COIN: readonly SendProblem[] = ['must-open-first', 'cannot-receive']

export function Paying({
  link,
  open,
  onArrived,
  onClose,
}: {
  link: Asks
  /** Not yet: they're still looking at whose phone it is, and everything is read in the meantime. */
  open: boolean
  /** Stellar has it. */
  onArrived: () => void
  onClose: (paid: boolean) => void
}) {
  const { ask } = link
  const { wallet } = useAroundWallet()
  const { online } = useAround()
  const [d, setD] = useState<Draft>(() =>
    draftFor(ask.to, {
      ...{ amount: ask.amount ?? '', coin: ask.coin ?? 'native' },
      ...(ask.memo && { ...withMemo(ask.memo), fixed: true }),
    }),
  )
  const w = useWritten(d)
  const { known } = useStranger(d)
  const [view, setView] = useState<'amount' | 'coin' | 'check'>(ask.amount ? 'check' : 'amount')
  // What they read is what gets paid. Nothing that changes while they read it may change it.
  const [chosen, choose] = useState<What>()
  const [busy, setBusy] = useState(false)
  const [paid, setPaid] = useState<string>()
  const shut = () => onClose(!!paid)
  const going = usePaying(paid, shut)
  useEffect(() => (paid ? follow(paid) : undefined), [paid])
  const { actions } = useWallet()
  const arrived = !!paid && actions.some((a) => a.id === paid && a.state === 'done' && !a.back)
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when it has
  useEffect(() => {
    if (arrived) onArrived()
  }, [arrived])
  if (view === 'check' && !chosen && w.what) choose(w.what)

  // The dry run starts while they're still looking at the hands, or at the number.
  const { what } = w
  const key = online && what && [what.coin.id, what.amount].join()
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` says everything about `what`
  useEffect(() => {
    if (!key || !what) return
    const soon = setTimeout(() => void wallet.prepare(what).catch(() => undefined), ask.amount ? 0 : 400)
    return () => clearTimeout(soon)
  }, [key])

  const { problem } = w
  const stuck =
    open &&
    !chosen &&
    (known ||
      (problem && !NUMBER.includes(problem) && !COIN.includes(problem)) ||
      (ask.amount && (problem || w.lacks)))
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when it turns out so
  useEffect(() => {
    if (!stuck) return
    onClose(false)
    openAsk(link)
  }, [!!stuck])

  const again = () => {
    choose(undefined)
    setView('amount')
  }
  const shown: Shown =
    going ??
    (view === 'coin'
      ? {
          ...{ name: t`Pay with`, view, onBack: () => setView('amount') },
          children: (
            <Coins
              of={w.list}
              now={d.coin}
              onPick={(coin) => {
                // The same number of another coin is another amount of money.
                if (coin !== d.coin) setD({ ...d, coin, amount: '' })
                setView('amount')
              }}
            />
          ),
        }
      : view === 'amount'
        ? {
            ...{ name: t`Pay`, view },
            children: (
              <Much
                key={d.coin}
                {...{ d, w }}
                onWrite={(amount) => setD((d) => ({ ...d, amount }))}
                onCoin={() => setView('coin')}
                onNext={() => setView('check')}
              />
            ),
          }
        : {
            ...{ name: t`Check and pay`, view: 'deal' },
            ...(!ask.amount && !busy && { onBack: again }),
            children: chosen ? (
              <Checked
                {...{ what: chosen, draft: d }}
                wrote={ask.note}
                onBusy={setBusy}
                onBack={ask.amount ? shut : again}
                onOther={(what) => {
                  if (what === 'memo' || ask.amount) return [onClose(false), openAsk(link)]
                  choose(undefined)
                  setView('coin')
                }}
                onPaid={(id) => {
                  setBusy(false)
                  setPaid(id)
                }}
              />
            ) : (
              <Reading of={w.receiver} />
            ),
          })
  return (
    <div className="sw contents">
      <Sheet of={open ? shown : undefined} stays={busy || !!shown.stays} onClose={shut} />
    </div>
  )
}

/** Before the last look can be drawn, or when the address couldn't be looked up. */
function Reading({ of }: { of: ReturnType<typeof useWritten>['receiver'] }) {
  const { online } = useAround()
  if (online && !of.isError) return <div className="ck ck-waits" role="status" aria-label={t`Checking`} />
  return (
    <div className="ck">
      <p className="ck-says" role="alert">
        {online ? t`Couldn’t check this address.` : t`You’re offline`}
      </p>
      <Button busy={of.isFetching && online} disabled={!online} onClick={() => void of.refetch()}>
        {t`Try again`}
      </Button>
    </div>
  )
}

/** Nothing was asked for, so whoever pays says how much. */
function Much({
  d,
  w,
  onWrite,
  onCoin,
  onNext,
}: {
  d: Draft
  w: ReturnType<typeof useWritten>
  onWrite: (amount: string) => void
  onCoin: () => void
  onNext: () => void
}) {
  const { data: home } = useHome()
  const { online } = useAround()
  const hide = useHide()
  const name = usePayee(d)
  const known = usualName(name, d.to)
  const before = home?.history?.rows.some((r) => isPaid(r) && r.who === d.to)
  const { coin, code, problem, what, receiver, lacks } = w
  const units = w.units ?? 0n
  const usd = home?.prices[d.coin]?.usd
  const cash = useCash({ amount: d.amount, usd, write: onWrite })
  const keys = useKeys()
  const says = problem && coin ? sendProblem(problem, coin.code, roundly(0n)) : undefined
  const other = !!lacks || (!!problem && COIN.includes(problem))
  const unread = online && receiver.isError
  return (
    <form
      className="ck tp"
      onSubmit={(e) => {
        e.preventDefault()
        if (unread) void receiver.refetch()
        else if (other) onCoin()
        else if (what && online) onNext()
      }}
    >
      <div className="tp-who">
        <Face of={d.to} name={known} size={44} />
        <span>
          {known && <b>{t`To ${known}`}</b>}
          <Ends of={d.to} copies={false} />
          {!known && <small>{before ? t`You paid them before` : t`New to you`}</small>}
        </span>
      </div>
      <Figure of={cash} code={code} wrong={says?.field === 'amount'} keys={keys} />
      <div className="py-parts">
        <Worth of={cash} {...{ units, code, usd }} />
        <Parts of={cash} free={coin && coin.free > 0n ? coin.free : 0n} />
      </div>
      <p className="tp-wrong" role="alert">
        {unread ? t`Couldn’t check this address.` : lacks ? t`You don’t have ${code}.` : says?.text}
      </p>
      <button type="button" className="sw-pick" aria-label={t`Pay with ${code}. Change it`} onClick={onCoin}>
        <Coin of={{ coin: d.coin, at: 'stellar' }} size={36} />
        <span>
          <b>{codeOf(d.coin)}</b>
          <small>{coin ? t`${hide(brief(fromUnits(coin.free)))} to spend` : '\u00a0'}</small>
        </span>
        <Caret size={14} />
      </button>
      {keys && <Keys of={cash.typed} />}
      <Foot>
        <Button
          type="submit"
          disabled={!online || (!unread && !other && !what && !!says)}
          busy={
            online &&
            !other &&
            !what &&
            !says &&
            (!coin || !receiver.data) &&
            (!unread || receiver.isFetching)
          }
        >
          {!online
            ? t`You’re offline`
            : unread
              ? t`Try again`
              : other
                ? t`Choose another coin`
                : says
                  ? says.button
                  : t`Review`}
        </Button>
      </Foot>
    </form>
  )
}
