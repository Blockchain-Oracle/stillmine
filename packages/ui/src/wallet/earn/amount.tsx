/** How much, and what that changes, moving while it's typed: what lending brings, or how far XLM may still fall. */
import { t } from '@lingui/core/macro'
import { EARN } from '@stillmine/core/config'
import { covers as coversOf, type Loan, loanAfter, soldAt } from '@stillmine/core/earn/check'
import { fromUnits } from '@stillmine/core/money'
import { ltr, percent } from '@stillmine/core/say'
import { useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useEffect } from 'react'
import { useAround } from '../../data.tsx'
import { Caret } from '../../icons/bold.tsx'
import { Purse } from '../../icons/bold-more.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useHide, useSaved } from '../bindings.tsx'
import { useOpen } from '../frame.tsx'
import { Keys } from '../pay/keys.tsx'
import { TypedInput, useAmount, useKeys } from '../pay/typed.tsx'
import { brief, codeOf } from '../pieces.tsx'
import { Foot } from '../swap/deal.tsx'
import { writeSwap } from '../swap/draft.ts'
import { Coin, fit, Note } from '../swap/note.tsx'
import { Ahead } from './ahead.tsx'
import { useEarn, writeEarn } from './draft.ts'
import { Fall } from './fall.tsx'
import { trying } from './says.ts'
import { type Does, YOU } from './words.ts'

const XLM = 'native'
/** Our own keys only where the drawer still fits over them. In pixels. */
const ROOM = 800
const PARTS = [25, 50, 75, 100] as const
/** Further than this and nearly all of it lies still, so it isn't offered. */
const FARTHEST = 0.8
const about = (units: bigint, coin: string) => ltr(`${brief(fromUnits(units))}\u00a0${codeOf(coin)}`)

export function Amount({ does, onClose }: { does: Does; onClose: () => void }) {
  const { wallet } = useAroundWallet()
  const { id, network, owner } = useSaved()
  const { online } = useAround()
  const cache = useQueryClient()
  const open = useOpen()
  const hide = useHide()
  const keys = useKeys(ROOM)
  const e = useEarn(does, true)
  const { coin, pool, there, units, what, wrong, shut, loan, most, free, lent, more, covers, of } = e
  const typed = useAmount(e.draft.amount, (amount) => writeEarn(id, { does, amount, all: undefined }))

  // Tried out while they're still looking at the number, so the next view opens ready.
  const ready = online && what && !e.isNew && JSON.stringify(what)
  // biome-ignore lint/correctness/useExhaustiveDependencies: `ready` says everything about `what`
  useEffect(() => {
    if (!ready || !what) return
    const soon = setTimeout(() => void cache.prefetchQuery(trying(wallet, { network, owner }, what, of)), 400)
    return () => clearTimeout(soon)
  }, [ready])

  const known = !!pool && !!e.home
  /** Nothing here to do it with. */
  const nothing =
    !known || typed.value
      ? undefined
      : (does === 'lend' || does === 'put-down') && !free
        ? t`You have no ${coin.code} here`
        : does === 'take-out' && !lent
          ? t`Nothing to take out`
          : does === 'pay-back' && !loan.owed
            ? t`You owe nothing`
            : does === 'take-back' && !loan.down
              ? t`Nothing to take back`
              : does === 'pay-back' && !free
                ? t`You owe ${about(loan.owed, coin.id)}, and have none here`
                : undefined
  if (nothing) {
    const swaps = (does === 'lend' && !free) || (does === 'pay-back' && !!loan.owed)
    return (
      <div className="ck">
        <p className="go-says">
          <b>{nothing}</b>
          {swaps && <span>{t`Swap for some, or get paid in it.`}</span>}
        </p>
        <Foot>
          {swaps && coin.id !== XLM ? (
            <Button
              onClick={() => {
                writeSwap(id, { give: XLM, into: coin.id, amount: '', giveAt: undefined, intoAt: undefined })
                open('/swap')
              }}
            >{t`Swap for ${coin.code}`}</Button>
          ) : (
            <Button onClick={onClose}>{t`Close`}</Button>
          )}
        </Foot>
      </div>
    )
  }

  const part = (n: number) => {
    if (!most) return
    const value = fromUnits(n === 100 ? most : (most * BigInt(n)) / 100n)
    typed.take({ value, at: value.length })
    writeEarn(id, { does, amount: value, all: n === 100 || undefined })
  }
  /** The other one, when there are two. */
  const other = e.from.find((c) => c !== coin.id)
  const has =
    does === 'take-out' ? lent : does === 'take-back' ? loan.down : does === 'borrow' ? undefined : free
  const trouble = shut
    ? `${shut[0]}.${shut[1] ? ` ${shut[1]}` : ''}`
    : e.silent && online
      ? t`Couldn’t reach the pool.`
      : wrong?.text
  const says =
    trouble ??
    (!there
      ? ''
      : does === 'lend'
        ? t`${percent(there.lends)} a year today. It moves`
        : does === 'borrow'
          ? t`Costs ${percent(there.borrows)} a year today. It moves`
          : does === 'take-out'
            ? units && lent > units && !e.all
              ? t`${about(lent - units, coin.id)} stays lent`
              : t`${percent(there.lends)} a year today`
            : does === 'pay-back'
              ? units && !e.all && loan.owed > units
                ? t`Then you owe ${about(loan.owed - units, coin.id)}`
                : units
                  ? t`Then you owe nothing`
                  : t`You owe ${about(loan.owed, coin.id)}`
              : does === 'take-back' && most !== undefined
                ? t`${about(most, coin.id)} can come back`
                : t`It all stays yours`)
  const submit = (ev: FormEvent) => {
    ev.preventDefault()
    if (what && online) open(`/earn/${does}/check`)
  }
  return (
    <form onSubmit={submit} className="ck er-form">
      <Note place="stellar" owner={owner}>
        <div className="sw-line">
          <span>{YOU[does]}</span>
          {has !== undefined && known && (
            <span className="sw-has">
              {does !== 'take-out' && does !== 'take-back' && <Purse size={15} />}
              <span className="sr-only">{t`You have`}</span> {hide(brief(fromUnits(has)))}
            </span>
          )}
          {does === 'borrow' && !!most && (
            <span className="sw-has">{t`Up to ${brief(fromUnits(most))}`}</span>
          )}
        </div>
        <div className="sw-line sw-big">
          <span className="sw-amount">
            <span style={fit(typed.shown.length)}>
              <TypedInput of={typed} code={coin.code} wrong={!!wrong} {...{ keys }} />
            </span>
          </span>
          {other ? (
            <button
              type="button"
              className="sw-pick"
              aria-label={t`${coin.code}. Change to ${codeOf(other)}`}
              onClick={() => writeEarn(id, { does, coin: other, amount: '', all: undefined })}
            >
              <Coin of={{ coin: coin.id, at: 'stellar' }} size={36} />
              <b>{coin.code}</b>
              <Caret size={14} />
            </button>
          ) : (
            <span className="sw-pick">
              <Coin of={{ coin: coin.id, at: 'stellar' }} size={36} />
              <b>{coin.code}</b>
            </span>
          )}
        </div>
        <div className="sw-line sw-small">
          {[PARTS.slice(0, 2), PARTS.slice(2)].map((two) => (
            <span key={two[0]} className="sw-parts">
              {two.map((n) => (
                <button key={n} type="button" className="sw-pill" disabled={!most} onClick={() => part(n)}>
                  {n === 100 ? t`Max` : percent(n / 100, 0)}
                </button>
              ))}
            </span>
          ))}
        </div>
      </Note>
      <p className="er-says" data-wrong={!!trouble || undefined} role={trouble ? 'alert' : undefined}>
        {says}
      </p>
      <Changes {...{ does, e, more, covers }} />
      {keys && (
        <div className="sw-keys">
          <Keys of={typed} />
        </div>
      )}
      <Foot>
        {!online ? (
          <Button disabled>{t`You’re offline`}</Button>
        ) : e.silent ? (
          <Button busy={e.busy} onClick={e.again}>{t`Try again`}</Button>
        ) : (
          <Button type="submit" disabled={!what}>
            {!units && !trouble ? t`Enter an amount` : (wrong?.button ?? t`Review`)}
          </Button>
        )}
      </Foot>
    </form>
  )
}

/** What this amount changes, drawn. */
function Changes({
  does,
  e,
  more,
  covers,
}: {
  does: Does
  e: ReturnType<typeof useEarn>
  more: bigint | undefined
  covers: number
}) {
  const { id } = useSaved()
  const { there, units, loan, sides, coin, free, lent, xlm, what } = e
  if (does === 'lend')
    return there ? (
      <Ahead units={units || lent || free} coin={coin.id} rate={there.lends} />
    ) : (
      <div className="er-ahead" />
    )
  if (does === 'take-out') return null
  if (does !== 'borrow') {
    if (!loan.owed) return null
    const next = what ? loanAfter(what, loan) : loan
    const at = sides && soldAt(next, sides)
    return (
      <Fall
        sold={next.owed ? at : undefined}
        today={sides?.down.usd}
        close={!!sides && !!at && at / sides.down.usd > 1 / EARN.warns}
      />
    )
  }
  // Before there's an amount, it's drawn for one that's as they'd usually have it.
  const owed = loan.owed + (units ?? 0n)
  const put = units ? (more ?? 0n) : 0n
  const next: Loan = { down: loan.down + put, owed }
  const fallOf = (extra: bigint) =>
    sides && owed ? 1 - 1 / Math.max(1, coversOf({ down: loan.down + extra, owed }, sides)) : 0
  const low = Math.max(1 - 1 / EARN.covers, Math.ceil(fallOf(0n) * 100) / 100)
  const high = Math.min(FARTHEST, Math.floor(fallOf(xlm) * 100) / 100)
  const at = sides && (owed ? soldAt(next, sides) : sides.down.usd / covers / EARN.over)
  return (
    <>
      <Fall
        sold={at}
        today={sides?.down.usd}
        now={1 - 1 / covers}
        range={units && sides ? [low, high] : undefined}
        onPick={(fall) => writeEarn(id, { does, covers: Math.max(EARN.covers, 1 / (1 - fall)) })}
      />
      <p className="er-puts">
        <span>{t`You put down`}</span>
        <b>{units && more !== undefined ? about(more, XLM) : '—'}</b>
      </p>
    </>
  )
}
