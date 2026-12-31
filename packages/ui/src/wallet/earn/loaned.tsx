/** Borrow: what they could have without selling their Lumens, or what they owe, over Lumens' own graph with its end on it. */
import { t } from '@lingui/core/macro'
import { EARN } from '@stillmine/core/config'
import { AGO } from '@stillmine/core/market'
import { fromUnits } from '@stillmine/core/money'
import { locale, ltr, percent } from '@stillmine/core/say'
import { useEffect, useMemo } from 'react'
import { useOnline } from '../../data.tsx'
import { Plus } from '../../icons/bold.tsx'
import { Button } from '../../parts.tsx'
import { useWhole } from '../amount/rows.tsx'
import { useHide, useMoney } from '../bindings.tsx'
import type { Pinning } from '../market/aim.ts'
import type { Pin, Pull } from '../market/drawing.ts'
import { Graph } from '../market/graph.tsx'
import { weaves } from '../market/tint.ts'
import { brief, Logo } from '../pieces.tsx'
import { usdOf } from '../rounds/slips.ts'
import { ThingLogo } from '../thing.tsx'
import type { Borrowing } from './borrowing.ts'
import { coverAt, stepAt } from './borrowing.ts'
import { type Task, useEnds } from './trays.tsx'
import { Sum, Turning } from './turning.tsx'
import '../market/graph.css'

const XLM = 'native'
/** Closer to its end than this, it's said in red, and what helps stands in front. */
export const NEAR = EARN.near
const NONE: number[] = []
const NO_DOTS: never[] = []
const YEAR = 365 * 86_400
/** Whole Lumens, where there's a tile's room for them. */
const some = (amount: string) =>
  Number(amount) < 10
    ? brief(amount)
    : new Intl.NumberFormat(locale(), { maximumFractionDigits: 0, roundingMode: 'trunc' }).format(
        Number(amount),
      )

export function Loaned({
  of: b,
  read,
  acts,
  chosen,
  pins,
  onStep,
  onTask,
  onAdd,
}: {
  of: Borrowing
  read: number
  acts: boolean
  /** Where a loan they're choosing would end, in dollars, and whether it can be pulled. */
  chosen: { at: number; pulls: boolean } | undefined
  pins: Pinning
  onStep: (to: number) => void
  onTask: (to: Task) => void
  onAdd: () => void
}) {
  const online = useOnline()
  const { money, price, rate } = useMoney()
  const written = useEnds(b)
  const whole = useWhole()
  const hide = useHide()
  const { loan } = b
  const owes = loan.owed > 0n
  const none = b.known && !b.xlm && !loan.down
  const from = b.comes(b.ends)
  const fall = b.ends !== undefined && b.price ? 1 - b.ends / b.price : undefined
  const near = owes && fall !== undefined && fall < NEAR
  const cost = b.cost === undefined ? undefined : ltr(percent(b.cost))

  // The line is drawn where the graph's own price would be after that fall. On Mainnet both go by one price.
  /** Under ten cents a day two places say nothing. */
  const small = (n: number) => (n < 0.1 ? price(n) : money(n))
  const ends = chosen?.at ?? (owes ? from : undefined)
  const part = ends !== undefined && b.price ? ends / b.price : undefined
  const at = part !== undefined && b.usd !== undefined ? part * b.usd : undefined
  const says =
    ends === undefined || part === undefined
      ? ''
      : b.same
        ? t`Ends at ${price(ends)}`
        : t`Ends ${ltr(percent(1 - part, 0))} lower`
  const pulls = !!chosen?.pulls
  useEffect(() => {
    const pin: Pin | undefined =
      at === undefined ? undefined : { id: 'ends', usd: at * rate, says, past: 'under', pulls }
    pins.set(pin && { list: [pin], sees: 'ends' })
  }, [pins, at, says, pulls, rate])
  useEffect(() => () => pins.set(undefined), [pins])
  const onPin = (p: Pull) => {
    if (p.usd && b.usd) onStep(stepAt(Math.max(0, 1 - p.usd / rate / b.usd)))
  }

  const sells = owes && b.selling
  const red = near || sells
  const card = owes && (
    <div className="ea-loan" data-near={red || undefined}>
      {sells ? (
        <p>
          <b>{t`Blend is selling some of your Lumens`}</b>
          <small>
            {b.iced
              ? t`It’s on its way and has to run its course.`
              : t`Pay some back or add Lumens, and it stops.`}
          </small>
        </p>
      ) : near && fall !== undefined && b.ends !== undefined ? (
        <p>
          <b>{t`${ltr(percent(Math.max(0, fall)))} away from its end`}</b>
          <small>
            {b.same
              ? t`If Lumens falls to ${price(b.ends)}, Blend sells some of yours to pay the loan.`
              : t`Then Blend sells some of yours to pay the loan.`}
          </small>
        </p>
      ) : null}
      <div className="ea-tiles">
        <span>
          <small>{t`Ends at`}</small>
          <b>{written(from)}</b>
        </span>
        <span>
          <small>{t`Can still fall`}</small>
          <b>{fall === undefined ? '—' : ltr(percent(Math.max(0, fall)))}</b>
        </span>
        <button type="button" disabled={!online} onClick={() => onTask('more')}>
          <small>{t`Backed by`}</small>
          <b>
            <Logo id={XLM} code="XLM" />
            {hide(ltr(some(fromUnits(loan.down))))}
            <Plus size={14} />
          </b>
        </button>
      </div>
      {acts && (
        <div className="ea-two-acts">
          {red ? (
            <>
              <Button quiet disabled={!online} onClick={() => onTask('back')}>{t`Pay back`}</Button>
              <Button disabled={!online} onClick={() => onTask('more')}>{t`Add Lumens`}</Button>
            </>
          ) : (
            <>
              <Button quiet disabled={!online || !!b.shut} onClick={() => onTask('borrow')}>
                {t`Borrow more`}
              </Button>
              <Button disabled={!online} onClick={() => onTask('back')}>{t`Pay back`}</Button>
            </>
          )}
        </div>
      )}
    </div>
  )
  const could = b.mostAt(EARN.covers)
  const example = b.price === undefined ? undefined : (1_000 * b.price) / coverAt(4)
  return (
    <>
      <section className="ea-could">
        <p className="ea-cap">
          {owes
            ? t`You owe`
            : none
              ? t`With ${ltr('1,000')} Lumens you could borrow`
              : t`You could borrow up to`}
        </p>
        {owes ? (
          <Turning usd={b.owed} from={read} a={(b.owed * (b.cost ?? 0)) / YEAR} still={!online} />
        ) : none ? (
          <Sum says={example === undefined ? '—' : whole(Math.floor(example))} />
        ) : (
          <Sum says={could === undefined ? '—' : hide(whole(Math.floor(usdOf(could))))} />
        )}
        <p className="ea-say">
          {cost === undefined
            ? ' '
            : owes
              ? t`${ltr(`+${small((b.owed * (b.cost ?? 0)) / 365)}`)} a day, at ${cost} a year`
              : none
                ? t`You keep the Lumens. It costs ${cost} a year.`
                : t`and keep your Lumens. It costs ${cost} a year.`}
        </p>
      </section>
      {red && card}
      {b.listed && b.usd !== undefined && (
        <LumensGraph {...{ b, pins, onPin }} away={part === undefined ? undefined : 1 - part} />
      )}
      {!red && card}
      {!owes && loan.down > 0n && (
        <div className="ea-loan">
          <p>
            <b>{t`${hide(ltr(`${some(fromUnits(loan.down))}\u00a0XLM`))} still put down`}</b>
            <small>{t`You owe nothing. Take it back when you like.`}</small>
          </p>
          <Button quiet disabled={!online} onClick={() => onTask('less')}>{t`Take it back`}</Button>
        </div>
      )}
      {!owes && acts && (
        <div className="ea-one">
          {none ? (
            <Button disabled={!online} onClick={onAdd}>{t`Add money to borrow`}</Button>
          ) : (
            <Button disabled={!online || !b.known || !!b.shut} onClick={() => onTask('borrow')}>
              {t`Borrow`}
            </Button>
          )}
        </div>
      )}
    </>
  )
}

function LumensGraph({
  b,
  pins,
  onPin,
  away,
}: {
  b: Borrowing
  pins: Pinning
  onPin: (p: Pull) => void
  away: number | undefined
}) {
  const it = b.listed
  // The shortest one in which its end can be seen, by how far away that is.
  const opens = away === undefined ? '1Y' : away < 0.1 ? '1W' : away < 0.25 ? '1M' : '1Y'
  const ghost = useMemo(() => <ThingLogo of={{ id: XLM, code: 'XLM' }} plain mark />, [])
  if (!it || b.usd === undefined) return null
  return (
    <div className="ea-graph" style={weaves(it.tint)}>
      <Logo id={XLM} code="XLM" />
      <Graph
        key={opens}
        under
        {...{ opens, id: XLM, name: 'Lumens', usd: b.usd, dots: NO_DOTS, ghost, pins, onPin, away }}
        day={it.ago[AGO.indexOf('1D')] ?? undefined}
        first={it.line ?? NONE}
        calm={false}
        steady={false}
      />
    </div>
  )
}
