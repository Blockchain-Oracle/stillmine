/** What a trade leaves behind: what they put in, what became of it, and the record on Stellar. Printed like a ticket. */
import { t } from '@lingui/core/macro'
import { day, ltr, percent } from '@stillmine/core/say'
import { thingIdOf } from '@stillmine/core/trade/check'
import { type Ended, wonBy } from '@stillmine/core/trade/ended'
import { short } from '@stillmine/core/words'
import { useMemo } from 'react'
import { Close } from '../../icons/bold-more.tsx'
import { Out } from '../../icons/bold-round.tsx'
import { Button } from '../../parts.tsx'
import { useMoney, useSaved } from '../bindings.tsx'
import { cells } from '../cells.ts'
import { site } from '../link.ts'
import { handOn } from '../market/more.tsx'
import { recordOf } from '../pieces-more.tsx'
import { Torn } from '../rounds/receipt.tsx'
import { usdOf } from '../rounds/slips.ts'
import { clockAt } from '../rounds/written.ts'
import { ThingLogo } from '../thing.tsx'
import { nameOf, signed, titleOf } from './words.ts'
import '../rounds/rounds.css'

/** How it ended, as somebody would say it. */
export const howOf = ({ why, long, left }: Pick<Ended, 'why' | 'long' | 'left'>) =>
  why === 'stop'
    ? long
      ? t`Stop loss closed your long`
      : t`Stop loss closed your short`
    : why === 'profit'
      ? long
        ? t`Take profit closed your long`
        : t`Take profit closed your short`
      : why === 'end'
        ? left
          ? long
            ? t`Part of your long ended`
            : t`Part of your short ended`
          : long
            ? t`Your long ended`
            : t`Your short ended`
        : left
          ? long
            ? t`You closed part of your long`
            : t`You closed part of your short`
          : long
            ? t`You closed your long`
            : t`You closed your short`

export function Slip({ of: e, onClose }: { of: Ended; onClose: () => void }) {
  const { network } = useSaved()
  const { money, price } = useMoney()
  const [put, back, kept] = [e.put, e.back, e.kept ?? 0].map((x) => usdOf(BigInt(x))) as [
    number,
    number,
    number,
  ]
  const won = usdOf(wonBy(e))
  const name = nameOf(e.on)
  const at = e.price && price(usdOf(BigInt(e.price)))
  const when = `${day(e.at * 1_000, 'short')}, ${clockAt(e.at)}`
  const code = useMemo(() => cells(recordOf(network, e.hash)), [network, e.hash])
  const lost = put - back - kept
  const good = won > 0.004
  const title = titleOf(e)
  const much = signed(won, money)
  return (
    <article className="rc" data-is={good ? 'won' : 'lost'} aria-label={t`Receipt`}>
      <Torn />
      <div className="rc-top">
        <h3>{howOf(e)}</h3>
        <b>{much}</b>
        <p>
          <ThingLogo of={{ id: thingIdOf(e.on), code: e.on }} plain />
          <span>
            {!at
              ? `${name}, ${when}`
              : e.why === 'self'
                ? t`${name} was at ${at}, ${when}`
                : t`${name} reached ${at}, ${when}`}
          </span>
        </p>
        <button type="button" aria-label={t`Close`} onClick={onClose}>
          <Close size={18} />
        </button>
      </div>
      <div className="rc-rest">
        <dl>
          <div>
            <dt>{t`You put in`}</dt>
            <dd>{money(put)}</dd>
          </div>
          {e.why === 'end' && lost > 0.004 && (
            <div>
              <dt>{e.long ? t`Lost as ${name} fell` : t`Lost as ${name} rose`}</dt>
              <dd>{ltr(`−${money(lost)}`)}</dd>
            </div>
          )}
          {kept > 0.004 && (
            <div>
              <dt>{t`Noether’s ${ltr(percent(0.01, 0))} for ending it`}</dt>
              <dd>{ltr(`−${money(kept)}`)}</dd>
            </div>
          )}
          <div className="rc-sum">
            <dt>{t`Paid to you`}</dt>
            <dd>{money(back)}</dd>
          </div>
        </dl>
        <a className="rc-code" href={recordOf(network, e.hash)} target="_blank" rel="noreferrer">
          <svg viewBox={`0 0 ${code.size} ${code.size}`} shapeRendering="crispEdges" aria-hidden="true">
            <path d={code.path} fill="currentColor" />
          </svg>
          <span>{t`On Stellar`}</span>
          <b dir="ltr">{short(e.hash)}</b>
          <Out size={17} />
        </a>
        <div className="or-two">
          {good && (
            <Button quiet onClick={() => handOn(`${site}/c/${e.on}`, `${title}: ${much}`)}>{t`Share`}</Button>
          )}
          <Button onClick={onClose}>{t`Done`}</Button>
        </div>
      </div>
      <Torn low />
    </article>
  )
}
