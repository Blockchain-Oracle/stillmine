/** Dollars that are borrowed, with Lumens left behind them. How far those can fall is chosen here too. */
import { t } from '@lingui/core/macro'
import { fromUnits } from '@stillmine/core/money'
import { ltr, percent } from '@stillmine/core/say'
import { useEffect } from 'react'
import { useLocation } from 'wouter'
import { useOnline } from '../../data.tsx'
import { Button } from '../../parts.tsx'
import { useOne } from '../amount/one.ts'
import { Amount, useWhole } from '../amount/rows.tsx'
import { useHome, useMoney } from '../bindings.tsx'
import { Top, Yes } from '../perps/foot.tsx'
import { Strip } from '../perps/strip.tsx'
import { brief, codeOf } from '../pieces.tsx'
import { onlyDate } from '../pieces-more.tsx'
import { usdOf } from '../rounds/slips.ts'
import { type Borrowing, COVER, coverAt, fallAt } from './borrowing.ts'
import { useEarnNow } from './earn-now.ts'
import { whyEarn } from './says.ts'
import { Adding, type Task, type TrayOf, Two, useEnds } from './trays.tsx'
import '../market/trade.css'
import '../perps/perps.css'

const QUICK = [50, 100, 200]
/** What it would be with a hundred thousand Lumens, for somebody who has none and only looks. */
const LOOKS = 1_000_000_000_000n

export const inFall = (step: number) => ltr(percent(fallAt(step), 0))

export function Borrow({
  of: b,
  step,
  onStep,
  onEnds,
  onTask,
  onMade,
  onClose,
  onUse,
  holds,
}: TrayOf & {
  of: Borrowing
  step: number
  onStep: (to: number) => void
  /** Where the loan would end, for the graph. */
  onEnds: (at: number | undefined) => void
  onTask: (to: Task) => void
}) {
  const { data: home } = useHome()
  const online = useOnline()
  const { money } = useMoney()
  const written = useEnds(b)
  const whole = useWhole()
  const [, go] = useLocation()
  const cover = coverAt(step)
  const code = codeOf(b.borrows)
  const most = b.mostAt(cover) ?? 0n
  const none = b.known && !b.xlm && !b.loan.down
  const one = useOne({
    coin: { id: b.borrows, name: 'USD Coin', usd: 1 },
    free: none ? LOOKS : most,
    quick: { dollars: QUICK },
    begins: !none && most < 500_000_000n ? 'max' : 0,
    empty: none,
  })
  const { units, usd } = one
  const more = units > 0n ? b.needs(units, cover) : 0n
  const ends =
    units > 0n && more !== undefined ? b.endsAt(b.loan.down + more, b.loan.owed + units) : undefined
  const held = !!home?.coins.some((c) => c.id === b.borrows)
  const small = usd < 0.995
  const only = none || !b.known || !!b.shut || one.over || small || more === undefined || more > b.xlm
  const year = b.cost === undefined ? undefined : usd * b.cost
  const it = useEarnNow(
    {
      key: `borrow ${one.key} ${more} ${held}`,
      ...{ held, only },
      what: () =>
        units > 0n && more !== undefined
          ? {
              ...{ kind: 'earn', does: 'borrow', coin: { id: b.borrows, code }, amount: `${units}` },
              ...(more > 0n && {
                down: { coin: { id: 'native', code: 'XLM' }, amount: `${more}`, covers: cover },
              }),
            }
          : undefined,
    },
    (id) =>
      onMade(id, {
        usd,
        ends: ends === undefined ? undefined : written(ends),
        more: b.loan.down > 0n,
        ...(year !== undefined && { year }),
      }),
  )
  holds.current = it.busy
  useEffect(() => onEnds(ends), [ends, onEnds])
  useEffect(() => () => onEnds(undefined), [onEnds])
  if (it.adding) return <Adding coin={b.borrows} title={t`Borrowing ${whole(usd)}`} />

  const covers = whole(Math.floor(usdOf(most)))
  const why =
    none || !b.known
      ? undefined
      : b.shut
        ? b.shut
        : usdOf(most) < 1
          ? t`Your Lumens aren’t enough for that`
          : !units
            ? t`Type an amount`
            : one.over
              ? b.there && most === b.there.room
                ? t`Only ${covers} can be borrowed right now`
                : t`Your Lumens cover ${covers}`
              : small
                ? t`At least ${whole(1)}`
                : undefined
  const low = b.same && ends !== undefined ? b.lastAt(ends) : undefined
  const xlm = ltr(`${brief(fromUnits(more ?? 0n))}\u00a0XLM`)
  return (
    <div className="or lv-add ea-tray">
      <Top {...(b.loan.owed > 0n ? {} : { title: t`Borrow ${code}` })} busy={it.busy} onClose={onClose}>
        {b.loan.owed > 0n && (
          <Two
            now="borrow"
            of={[
              ['back', t`Pay back`],
              ['borrow', t`Borrow more`],
            ]}
            off={it.busy}
            onPick={onTask}
          />
        )}
      </Top>
      <Amount
        onUse={onUse}
        {...one.rows(none ? '' : one.over ? t`Your Lumens cover ${covers}` : t`Up to ${covers}`)}
      />
      <Strip
        now={step}
        most={COVER.length}
        says={t`Lumens can fall`}
        note={
          more
            ? b.loan.down > 0n
              ? t`${xlm} more behind it`
              : t`${xlm} behind it`
            : t`Slide it for more room`
        }
        label={t`How far Lumens can fall before it ends`}
        writes={inFall}
        spoken={(n) => t`Lumens can fall ${inFall(n)}`}
        onNow={(to) => {
          onUse()
          onStep(to)
        }}
      />
      <dl className="or-lines">
        <div>
          <dt>{b.same ? t`Ends if Lumens falls to` : t`Ends at`}</dt>
          <dd>{written(ends)}</dd>
        </div>
        {low !== undefined && (
          <div>
            <dt>{t`Last that low`}</dt>
            <dd>{low === 'never' ? t`Not in the last year` : onlyDate(low)}</dd>
          </div>
        )}
        <div>
          <dt>{t`It costs`}</dt>
          <dd>
            {year === undefined
              ? '—'
              : usd
                ? t`${money(year)} a year`
                : t`${ltr(percent(b.cost ?? 0))} a year`}
          </dd>
        </div>
      </dl>
      {none ? (
        <Button disabled={!online} onClick={() => go('/add', { state: { from: '/earn' } })}>
          {t`Add money to borrow`}
        </Button>
      ) : (
        <Yes now={it} tone="ink" {...{ why, whyOf: whyEarn }} says={t`Slide to borrow ${whole(usd)}`} />
      )}
    </div>
  )
}
