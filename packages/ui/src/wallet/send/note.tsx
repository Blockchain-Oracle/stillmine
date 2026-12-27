/**
 * How much. It's a banknote in the wallet's own colour with whoever gets it as its portrait, and they write what it's
 * worth. The coin, the memo, the last look and what follows it all open in one drawer over it, so the note stays.
 */
import { plural, t } from '@lingui/core/macro'
import { isContract, isMany } from '@stillmine/core/address'
import { minuteIn } from '@stillmine/core/config'
import { type Action, keepsFor, paidTo, type What } from '@stillmine/core/flow'
import { fromUnits } from '@stillmine/core/money'
import { isPayable } from '@stillmine/core/people'
import { ltr, percent } from '@stillmine/core/say'
import { sendProblem, short } from '@stillmine/core/words'
import { type ReactNode, useEffect, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { Caret } from '../../icons/bold.tsx'
import { Turn } from '../../icons/bold-more.tsx'
import { AlertCircle } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useCalled, useHide, useHome, useMoney, useSaved, useWallet } from '../bindings.tsx'
import { useCash } from '../cash.ts'
import { type Draft, useDraft, writeDraft } from '../draft.ts'
import { useAlsoLent } from '../earn/loan.ts'
import { useReadTo } from '../frame.tsx'
import { Keys } from '../pay/keys.tsx'
import { ABOUT_WHO, giving, publicly, roundly, useStranger, useWorth, useWritten } from '../pay/payee.ts'
import { TypedInput, useKeys } from '../pay/typed.tsx'
import { brief, codeOf, exact, itemName, Thumb } from '../pieces.tsx'
import { Sheet, type Shown } from '../sheet.tsx'
import { Coin, fit, Note } from '../swap/note.tsx'
import { Bar } from './bar.tsx'
import { Checked } from './check.tsx'
import { Coins, Dates } from './choose.tsx'
import { usePaying } from './going.tsx'
import { MemoForm } from './memo.tsx'
import { Portrait } from './portrait.tsx'
import { useView } from './view.ts'

/** Our own keys, only where the note and the button leave the room for them. In pixels. */
const ROOM = 700
/** Parts of what they have, one press each. */
const PARTS = [25, 50, 75, 100] as const

type View = 'coin' | 'memo' | 'date'

export function NotePage({ step, on }: { step: string; on?: string | undefined }) {
  const { id, owner } = useSaved()
  const { actions } = useWallet()
  const { online } = useAround()
  const d = useDraft(id)
  const [, go] = useLocation()
  const page = useReadTo()
  const keys = useKeys(ROOM)
  const { view, open, close } = useView<View>('/send/amount')
  const [busy, setBusy] = useState(false)
  const w = useWritten(d)
  const r = w.receiver.data
  const { known } = useStranger(d)

  const checks = step === 'check'
  const now = d.item ? giving(d, owner, r) : w.what
  // What they read is what gets paid. Nothing that changes while they read it may change it.
  const [chosen, choose] = useState<What>()
  if (checks && !chosen && now) choose(now)
  if (!checks && chosen) choose(undefined)

  // Something is missing or wrong, and the page before says what. That can also be news about whoever gets it, which
  // came while they were reading.
  const wrong = chosen
    ? !d.item && w.theirs
    : w.receiver.isError || (d.item ? !!r && !now : w.problem || w.lacks)
  const lost = on
    ? undefined
    : known || (!d.link && !isPayable(d.to)) || (d.item && (!checks || wrong))
      ? '/send'
      : (checks && wrong) || (!checks && step !== 'amount')
        ? '/send/amount'
        : undefined
  useEffect(() => {
    if (lost) go(lost, { replace: true })
  }, [lost, go])

  const shut = () => {
    setBusy(false)
    const was: { over?: boolean; from?: unknown } | null = window.history.state
    if (was?.over || typeof was?.from === 'string') return window.history.back()
    // After paying, that's Home.
    if (on) go('/')
    else go(d.item ? '/send' : '/send/amount', { replace: true })
  }
  const paying = usePaying(on, shut)
  const shown = ((): Shown | undefined => {
    if (on) return paying
    if (checks)
      return {
        ...{
          name: d.link ? t`Send with a link` : d.item ? t`Check and send` : t`Check and pay`,
          view: 'deal',
        },
        children: chosen ? (
          <Checked
            key={d.link}
            {...{ what: chosen, draft: d }}
            onBusy={setBusy}
            onBack={shut}
            onOther={(view) => go('/send/amount', { replace: true, state: { view, pushed: true } })}
            onPaid={(paid) => {
              setBusy(false)
              go(`/send/on/${paid}`, { replace: true, state: { home: true } })
              writeDraft(id)
            }}
          />
        ) : (
          <div className="ck ck-waits" role="status" aria-label={t`Checking`}>
            {!online && <p className="ck-says">{t`You’re offline`}</p>}
          </div>
        ),
      }
    if (view === 'coin')
      return {
        ...{ name: t`Pay with`, view },
        children: (
          <Coins
            of={w.list}
            now={w.coin?.id}
            onPick={(coin) => {
              // The same number of another coin is another amount of money.
              if (coin !== w.coin?.id) writeDraft(id, { coin, amount: '' })
              close()
            }}
          />
        ),
      }
    if (view === 'memo') return { name: t`Memo`, view, children: <MemoForm onDone={close} /> }
    if (view === 'date')
      return {
        ...{ name: t`When does it come back?`, view },
        children: <Dates now={d.link} onPick={(link) => [writeDraft(id, { link }), close()]} />,
      }
    return undefined
  })()

  const a = on ? actions.find((x) => x.id === on) : undefined
  const back = () => (on ? shut() : go('/send'))
  return (
    <main className="sc sw py" ref={page} data-keys={(keys && !on && !d.item) || undefined}>
      <Bar
        title={
          d.link || a?.job.link ? t`Send with a link` : d.item || a?.what.kind === 'give' ? t`Send` : t`Pay`
        }
        onBack={back}
      />
      <div className="sw-main py-main">
        {on ? (
          a && <Written of={a} />
        ) : d.item ? (
          <Bill to={d.to} name={d.star}>
            <Thumb item={d.item} big />
            <b className="py-given">{itemName(d.item)}</b>
          </Bill>
        ) : (
          // A new coin is a new amount, and what they typed in dollars was about the last one.
          <Writing key={d.coin} {...{ d, w, keys, open }} />
        )}
      </div>
      <Sheet of={shown} stays={busy} onClose={() => (on || checks ? shut() : close())} />
    </main>
  )
}

/** The note itself: who it's for in the frame, and everything about the money under it. */
export function Bill({
  to,
  name,
  onWho,
  children,
}: {
  /** Nobody: it goes to whoever opens the link. */
  to?: string | undefined
  name?: string | undefined
  /** To somebody else instead. */
  onWho?: () => void
  children: ReactNode
}) {
  const { owner } = useSaved()
  const called = useCalled()
  const own = to && called(to)
  const known = name ?? (own === (to && short(to)) ? undefined : own)
  const inside = (
    <>
      <Portrait of={to} name={known} by={owner} size={96} />
      <b>
        {to ? (known ?? <bdi>{short(to)}</bdi>) : t`Whoever opens the link`}
        {onWho && <Caret size={14} />}
      </b>
    </>
  )
  return (
    <div className="py-bill">
      <Note place="stellar" owner={owner}>
        {onWho ? (
          <button
            type="button"
            className="py-who"
            aria-label={t`To ${known ?? short(to ?? '')}. Change it`}
            onClick={onWho}
          >
            {inside}
          </button>
        ) : (
          <div className="py-who">{inside}</div>
        )}
        {children}
      </Note>
    </div>
  )
}

/** As it was approved. It stays under the drawer that follows it. */
function Written({ of: a }: { of: Action }) {
  const worth = useWorth()
  const { what } = a
  if (what.kind !== 'send' && what.kind !== 'give') return null
  const amount = what.kind === 'send' ? exact(what.amount) : ''
  return (
    <Bill to={a.job.link ? undefined : paidTo(what)}>
      {what.kind === 'give' ? (
        <>
          <Thumb item={what.item} big />
          <b className="py-given">{itemName(what.item)}</b>
        </>
      ) : (
        <>
          <p className="sw-amount py-amount">
            <span style={fit(amount.length)}>{amount}</span>
          </p>
          <p className="py-worth">{[what.coin.code, worth(what)].filter(Boolean).join(' · ')}</p>
        </>
      )}
    </Bill>
  )
}

function Writing({
  d,
  w,
  keys,
  open,
}: {
  d: Draft
  w: ReturnType<typeof useWritten>
  keys: boolean
  open: (view: View) => void
}) {
  const { wallet } = useAroundWallet()
  const { id } = useSaved()
  const { online } = useAround()
  const { data: home } = useHome()
  const { money } = useMoney()
  const hide = useHide()
  const [, go] = useLocation()
  const { receiver, list, coin, code, lacks, memo, problem, what } = w
  const units = w.units ?? 0n
  const link = d.link && minuteIn(d.link, Date.now())
  const { to } = d
  /** What goes along and comes back has to be there too. */
  const borrows = coin
    ? keepsFor({ kind: 'send', coin, amount: '0', to, ...(memo && { memo }), ...(link && { link }) })
    : 0n
  const most = coin ? (coin.id === 'native' ? coin.free - borrows : coin.free) : 0n
  const free = most > 0n ? most : 0n
  const lent = useAlsoLent(coin?.id)
  const says = problem && coin ? sendProblem(problem, coin.code, roundly(borrows), !!link) : undefined
  const cash = useCash({
    ...{ amount: d.amount, usd: home?.prices[d.coin]?.usd },
    write: (amount) => writeDraft(id, { amount }),
  })
  const { typed, each, put } = cash

  // The dry run starts while they're still looking at the number, so the drawer opens ready.
  const key = online && what && [what.coin.id, what.amount, what.to, what.memo?.kind, what.memo?.value].join()
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` says everything about `what`
  useEffect(() => {
    if (!key || !what) return
    const soon = setTimeout(() => void wallet.prepare(what).catch(() => undefined), 400)
    return () => clearTimeout(soon)
  }, [key])

  const spendable = list.filter((h) => h.free > 0n)
  const unread = receiver.isError && isPayable(to) && !says
  const wrong = lacks
    ? lacks.twin
      ? t`Yours is another maker’s ${code}.`
      : t`You don’t have ${code}.`
    : online && unread
      ? t`Couldn’t check this address.`
      : (problem === 'too-much' && lent) || says?.text
  /** One press puts it right. */
  const fix =
    problem === 'two-memos' || problem === 'no-memo-there'
      ? { memo: '', kind: undefined, fixed: undefined }
      : problem === 'must-open-first'
        ? { coin: 'native', amount: '' }
        : undefined
  const asks = says?.field === 'memo' && !fix
  const [press, onPress, waiting]: [string, (() => void)?, boolean?] = !online
    ? [t`You’re offline`]
    : lacks
      ? spendable.length
        ? [t`Choose another coin`, () => open('coin')]
        : [t`Add money`, () => go('/add', { state: { from: '/send/amount' } })]
      : unread
        ? [t`Try again`, () => void receiver.refetch(), receiver.isFetching]
        : fix
          ? [says?.button ?? '', () => writeDraft(id, fix)]
          : asks
            ? [says.button, () => open('memo')]
            : problem === 'needs-xlm' && coin?.id !== 'native'
              ? [says?.button ?? '', () => go('/add', { state: { from: '/send/amount' } })]
              : problem && ABOUT_WHO.includes(problem)
                ? [says?.button ?? '', () => go('/send')]
                : says
                  ? [says.button]
                  : [
                      t`Review`,
                      what && (() => go('/send/check', { state: { over: true } })),
                      !what && (!coin || (!link && !receiver.data)),
                    ]

  const theirs = publicly(receiver.data)
  const must = receiver.data?.memo || theirs?.memo === 'must'
  // What opens a new address has no room for one. One that's written already stays, with what's wrong about it.
  const mayMemo = !link && !isMany(to) && !isContract(to) && (!!d.memo || receiver.data?.opened !== false)
  const usd = home?.prices[d.coin]?.usd
  const worth = cash.sign
    ? ltr(`${exact(units)}\u00a0${code}`)
    : usd !== undefined && money(Number(fromUnits(units)) * usd)
  return (
    <form
      className="contents"
      onSubmit={(e) => {
        e.preventDefault()
        onPress?.()
      }}
    >
      <Bill to={to || undefined} name={d.star ?? theirs?.name} {...(!link && { onWho: () => go('/send') })}>
        {/* biome-ignore lint/a11y/noLabelWithoutControl: the input is inside it */}
        <label className="sw-amount py-amount">
          <span style={fit((typed.shown.length || 1) + (cash.sign ? 0.9 : 0) + 0.3)} dir="ltr">
            {cash.sign && <i aria-hidden="true">{cash.sign}</i>}
            <span className="py-typed">
              <span aria-hidden="true">{typed.shown || '0'}</span>
              <TypedInput
                of={typed}
                code={cash.sign ? cash.money : code}
                wrong={says?.field === 'amount'}
                {...{ keys }}
              />
            </span>
          </span>
        </label>
        <div className="py-parts">
          {typed.value ? (
            <>
              {each && (
                <button
                  type="button"
                  className="sw-worth"
                  aria-label={t`Type it in ${cash.sign ? code : cash.money}`}
                  onClick={() => cash.turn(units)}
                >
                  {worth}
                  <Turn size={13} />
                </button>
              )}
              <button type="button" className="sw-pill" disabled={!free} onClick={() => put(fromUnits(free))}>
                {t`Max`}
              </button>
            </>
          ) : (
            PARTS.map((n) => (
              <button
                key={n}
                type="button"
                className="sw-pill"
                disabled={!free}
                onClick={() => put(fromUnits((free * BigInt(n)) / 100n))}
              >
                {n === 100 ? t`Max` : percent(n / 100, 0)}
              </button>
            ))
          )}
        </div>
        <div className="py-foot">
          <button
            type="button"
            className="sw-pick"
            aria-haspopup="dialog"
            aria-label={t`Pay with ${code}. Change it`}
            onClick={() => open('coin')}
          >
            <Coin of={{ coin: d.coin, at: 'stellar' }} size={36} />
            <span>
              <b>{codeOf(d.coin)}</b>
              <small>
                {coin ? t`${hide(brief(fromUnits(coin.free)))} to spend` : lacks ? t`Not yours` : '\u00a0'}
              </small>
            </span>
            <Caret size={14} />
          </button>
          {d.link ? (
            <button type="button" className="sw-pill" aria-haspopup="dialog" onClick={() => open('date')}>
              {plural(d.link, { one: 'Back in # day', other: 'Back in # days' })}
              <Caret size={12} />
            </button>
          ) : (
            mayMemo && (
              <button
                type="button"
                className="sw-pill"
                aria-haspopup="dialog"
                data-asks={(asks && !d.memo) || undefined}
                onClick={() => open('memo')}
              >
                {d.memo ? (
                  <span className="py-memo">{t`Memo ${d.memo}`}</span>
                ) : must ? (
                  t`Add the memo`
                ) : (
                  t`Add a memo`
                )}
              </button>
            )
          )}
        </div>
      </Bill>
      <p className="sw-price sw-wrong" role="alert">
        {wrong && (
          <>
            <AlertCircle size={18} />
            <span>{wrong}</span>
          </>
        )}
      </p>
      {keys && <Keys of={typed} />}
      <div className="py-go">
        <Button type="submit" disabled={!onPress && !waiting} busy={!!waiting}>
          {press}
        </Button>
      </div>
    </form>
  )
}
