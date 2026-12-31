/** What their money earned, the year it's in the middle of, and where it lies. */
import { t } from '@lingui/core/macro'
import { day, ltr, percent } from '@stillmine/core/say'
import { useState } from 'react'
import { useAround } from '../../data.tsx'
import { Onward } from '../../icons/bold-market.tsx'
import { Button } from '../../parts.tsx'
import { useHide, useMoney, useSaved } from '../bindings.tsx'
import { namesOf } from './names.ts'
import type { Place } from './places.ts'
import type { Task } from './trays.tsx'
import { Sum, Turning } from './turning.tsx'
import { WayLogo } from './way-logo.tsx'
import { pastOf, weekAt, type Year } from './year.ts'
import { Bars } from './year.tsx'

const YEAR = 365 * 86_400

export function Earned({
  theirs,
  year,
  read,
  now,
  acts,
  stays,
  onOpen,
  onTask,
}: {
  /** The places with something of theirs in them, the largest first. */
  theirs: readonly Place[]
  year: Year | undefined
  /** When Stellar said how much there is. */
  read: number
  now: number
  /** The buttons stand here on a phone. On a computer the tray is beside it. */
  acts: boolean
  /** While a tray stands over the page, the list stays in sight above it. */
  stays: boolean
  onOpen: (p: Place) => void
  onTask: (to: Task, p: Place) => void
}) {
  const { network } = useSaved()
  const { online } = useAround()
  const { money } = useMoney()
  const hide = useHide()
  const [held, setHeld] = useState<number>()
  const [one] = theirs
  const all = theirs.reduce((sum, p) => sum + p.worth, 0)
  const brings = theirs.reduce((sum, p) => sum + p.worth * Math.max(0, p.rate ?? 0), 0)
  /** The traders' pot has no rate: nobody knows what a year brings there. */
  const known = theirs.some((p) => p.rate !== undefined)
  const rate = theirs.length === 1 && one?.rate !== undefined ? ltr(percent(one.rate)) : undefined
  const at = year && held !== undefined ? weekAt(held, pastOf(year.since, now), now) : undefined
  const then = at === undefined || !year ? undefined : year.by(at)
  const ahead = held !== undefined && year ? held >= pastOf(year.since, now) : false
  const a = brings / YEAR
  return (
    <section className="ea-mine">
      <p className="ea-cap">{year ? (year.earned < -0.005 ? t`You lost` : t`You earned`) : t`In there`}</p>
      {then !== undefined ? (
        <Sum says={hide(money(then)).replace('-', '−')} />
      ) : (
        <Turning usd={year?.earned ?? all} from={read} {...{ a }} still={!online} />
      )}
      <p className="ea-say">
        {at !== undefined
          ? ahead
            ? t`by ${day(at)}, if the rate stays`
            : t`by ${day(at)}`
          : !known
            ? year && t`since ${day(year.since)}`
            : rate
              ? t`${ltr(`+${hide(money(brings))}`)} a year if ${rate} stays`
              : t`${ltr(`+${hide(money(brings))}`)} a year if the rates stay`}
      </p>
      {year && known && <Bars of={year} {...{ now, held }} onHold={setHeld} />}
      <div className="ea-at" data-stays={stays || undefined}>
        {theirs.map((p) => {
          const names = namesOf(p.id, network)
          const by = p.rate === undefined ? undefined : ltr(percent(p.rate))
          return (
            <button key={p.id} type="button" className="ea-row" onClick={() => onOpen(p)}>
              <WayLogo id={p.id} />
              <span>
                <b>{p.id === 'pot' || p.id === 'blend' ? names.name : names.short}</b>
                <small>
                  {by === undefined
                    ? names.by
                    : p.way.by === 'noether'
                      ? t`${by} a year`
                      : p.how === 'coin'
                        ? t`${by} a year, sell it any time`
                        : t`${by} a year, out any time`}
                </small>
              </span>
              <b className="ea-much">{hide(money(p.worth))}</b>
              <Onward size={18} />
            </button>
          )
        })}
      </div>
      {acts && one && theirs.length === 1 && (
        <div className="ea-two-acts">
          <Button quiet disabled={!online} onClick={() => onTask('out', one)}>
            {t`Take out`}
          </Button>
          <Button disabled={!online || !one.open} onClick={() => onTask('in', one)}>
            {t`Put in more`}
          </Button>
        </div>
      )}
    </section>
  )
}
