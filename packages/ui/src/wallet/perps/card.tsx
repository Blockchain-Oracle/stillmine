/** What they have open: what it won so far, how far it is from its end, and the three things they can change about it. */
import { t } from '@lingui/core/macro'
import { ltr, percent } from '@stillmine/core/say'
import { type Open, wonAt } from '@stillmine/core/trade/check'
import type { Ended } from '@stillmine/core/trade/ended'
import { awayFrom, isNearEnd } from '@stillmine/core/trade/sums'
import { Plus } from '../../icons/few.tsx'
import { useWhole } from '../amount/rows.tsx'
import { useHide, useMoney } from '../bindings.tsx'
import { usdOf } from '../rounds/slips.ts'
import type { Live } from './live.ts'
import { type Goal, timesNow } from './sums.ts'
import { Track } from './track.tsx'
import { farOf, NAME, nameOf, signed, timesOf, wayOf } from './words.ts'

export type Changes = Goal | 'add'

export function Card({
  of: o,
  now,
  off,
  cut,
  closes = false,
  onChange,
}: {
  of: Open
  now: Live
  /** Without a connection nothing can be changed. */
  off: boolean
  /** The market closed a part of it by itself, because it was near its end. */
  cut?: Ended | undefined
  /** They closed it, and the market hasn't done it yet. */
  closes?: boolean | undefined
  onChange: (what: Changes) => void
}) {
  const { price, money } = useMoney()
  const whole = useWhole()
  const hide = useHide()
  const name = nameOf(o.on)
  const won = usdOf(wonAt(o, now.units))
  const put = usdOf(o.put)
  const tone = Math.abs(won) < 0.005 ? undefined : won > 0 ? 'in' : 'out'
  const at = (goal: Goal) => {
    const its = o[goal]
    return its && signed(usdOf(wonAt(o, its.at)), whole)
  }
  const cents = (units: bigint | string) => hide(whole(Math.round(usdOf(BigInt(units)) * 100) / 100))
  const size = cents(o.size)
  const tiles: [Changes, string, string | undefined][] = [
    ['stop', t`Stop loss`, at('stop')],
    ['profit', t`Take profit`, at('profit')],
    ['add', t`You put in`, undefined],
  ]
  return (
    <section className="lv-card" data-near={isNearEnd(o, now.units) || undefined}>
      <div className="lv-head">
        <span>
          <b>
            <span>{wayOf(o.long)}</span> <em>{timesOf(timesNow(o))}</em>
          </b>
          <small>{t`${size} of ${name}, from ${price(usdOf(o.from))}`}</small>
        </span>
        <span data-tone={tone ?? 'quiet'}>
          <b>{hide(signed(won, money))}</b>
          <small>{ltr(signedPart(put ? won / put : 0))}</small>
        </span>
      </div>
      <Track of={o} price={now.usd} />
      <p className="lv-ends">
        {o.ends ? (
          <>
            <span>{t`Ends at ${price(usdOf(o.ends))}`}</span>
            <span>{t`${farOf(awayFrom(o.ends, now.units))} away`}</span>
          </>
        ) : (
          <span data-never="">{t`No price ends it`}</span>
        )}
      </p>
      <div className="lv-tiles">
        {tiles.map(([what, says, is]) => (
          <button
            key={what}
            type="button"
            data-is={is ? what : undefined}
            disabled={off || !!o.going || closes}
            onClick={() => onChange(what)}
          >
            <small>{says}</small>
            <b key={is}>{what === 'add' ? cents(o.put) : (is ?? t`None`)}</b>
            {!is && <Plus size={15} />}
          </button>
        ))}
      </div>
      {cut?.left && (
        <p className="lv-going">
          {t`${NAME[o.by]} closed ${ltr(percent(partCut(cut), 0))} of it. ${cents(cut.left)} is still open.`}
        </p>
      )}
      {closes && <p className="lv-going">{t`${NAME[o.by]} is closing it now.`}</p>}
      {o.going && <p className="lv-going">{t`Your stop went off. The rest is being sold now.`}</p>}
    </section>
  )
}

const signedPart = (part: number) =>
  Math.abs(part) < 0.0005 ? percent(0) : `${part < 0 ? '−' : '+'}${percent(Math.abs(part))}`
/** What was closed, as a part of all there was. */
const partCut = (e: Ended) => Number(e.size) / (Number(e.size) + Number(e.left ?? 0))
