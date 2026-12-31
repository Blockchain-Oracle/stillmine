/**
 * What a ticket becomes when it's over: the same paper, printed longer. What they picked, how it ended, where the money
 * came from, and the record on Stellar.
 */
import { t } from '@lingui/core/macro'
import { endsAt, isAlone, other, type Round } from '@stillmine/core/rounds/check'
import { phaseOf } from '@stillmine/core/rounds/turns'
import { day, ltr } from '@stillmine/core/say'
import { short } from '@stillmine/core/words'
import { useMemo } from 'react'
import { Close } from '../../icons/bold-more.tsx'
import { Out } from '../../icons/bold-round.tsx'
import { ArrowLeft } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useSaved } from '../bindings.tsx'
import { cells } from '../cells.ts'
import { site } from '../link.ts'
import { handOn } from '../market/more.tsx'
import { recordOf } from '../pieces-more.tsx'
import { ThingLogo } from '../thing.tsx'
import { type RoundIs, useRound } from './asks.ts'
import { linkOf } from './at.ts'
import { useWhen } from './clock.ts'
import { asOf, type Slip, usdOf } from './slips.ts'
import { nameOf, SIDE, thingOf, timesOf } from './words.ts'
import { clockAt, useSums, useWritten } from './written.ts'

/** One torn edge, as wide as any drawer. */
const TEETH = `M0 7${Array.from({ length: 90 }, (_, i) => `L${i * 14 + 7} 0L${i * 14 + 14} 7`).join('')}V8H0Z`
export const Torn = ({ low }: { low?: boolean }) => (
  <svg className="rc-torn" data-low={low || undefined} width="100%" height="7" aria-hidden="true">
    <path d={TEETH} fill="currentColor" />
  </svg>
)

/** How a round ended, in one sentence that stands by itself in a chat. */
export function endedSays(
  r: Round,
  is: Pick<RoundIs, 'from' | 'to'>,
  far: (by: number, of: number) => string,
) {
  const [name, times] = [nameOf(r.coin), timesOf(r)]
  if (is.from === undefined || is.to === undefined) return t`${name}, up or down? ${times}`
  const by = is.to - is.from
  if (!by) return t`${name} ended where it began, ${times}.`
  const way = far(by, is.from)
  return by > 0 ? t`${name} went up by ${way}, ${times}.` : t`${name} went down by ${way}, ${times}.`
}

export function Receipt({
  slip,
  listed,
  onClose,
  onNext,
  onMore,
}: {
  slip: Slip
  /** It was opened from their list, so it leads back there. */
  listed: boolean
  onClose: () => void
  onNext: () => void
  onMore: () => void
}) {
  const { network } = useSaved()
  const { round, side } = slip
  const is = useRound(round)
  const x = asOf(slip, is)
  const { money, whole, brings } = useSums()
  const { far } = useWritten()
  const bets = useWhen((now) => phaseOf(round, now) === 'bet')
  const [put, got, name] = [usdOf(x.put), usdOf(x.got), nameOf(round.coin)]
  const alone = isAlone(x.pot)
  const [says, sum] = {
    in: [t`You’re in`, whole(put)],
    won: [t`You won`, ltr(`+${money(got - put)}`)],
    lost: [t`You lost`, ltr(`−${whole(put)}`)],
    back: [t`Given back`, whole(put)],
  }[x.is]
  // Their part of what the other side lost, before ours comes off.
  const cut = x.is === 'won' ? (x.pot[other(side)] * x.put) / x.pot[side] - (x.got - x.put) : 0n
  const over = `${day(endsAt(round) * 1_000, 'short')}, ${clockAt(endsAt(round))}`
  const about = t`${SIDE[side]} on ${name}, ${x.is === 'in' ? timesOf(round) : over}`
  const would = brings(got, bets)
  const code = useMemo(() => (x.hash ? cells(recordOf(network, x.hash)) : undefined), [network, x.hash])
  return (
    <article className="rc" data-is={x.is} aria-label={t`Receipt`}>
      <Torn />
      <div className="rc-top">
        <h3>{says}</h3>
        <b>{sum}</b>
        <p>
          <ThingLogo of={{ id: thingOf(round.coin), code: round.coin }} plain />
          <span>{x.is === 'back' && alone ? t`Nobody was on the other side` : about}</span>
        </p>
        <button type="button" aria-label={listed ? t`Back` : t`Close`} onClick={onClose}>
          {listed ? <ArrowLeft size={20} /> : <Close size={18} />}
        </button>
      </div>
      <div className="rc-rest">
        <dl>
          <div>
            <dt>{t`You put in`}</dt>
            <dd>{money(put)}</dd>
          </div>
          {cut > 0n && (
            <div>
              <dt>{t`Our 3% of the win`}</dt>
              <dd>{money(usdOf(cut))}</dd>
            </div>
          )}
          <div className="rc-sum">
            <dt>{x.is !== 'in' ? t`Paid to you` : side === 'up' ? t`If it goes up` : t`If it goes down`}</dt>
            <dd>
              {x.is !== 'in'
                ? money(got)
                : alone
                  ? t`you get your ${whole(put)} back`
                  : bets
                    ? t`you get about ${would}`
                    : t`you get ${would}`}
            </dd>
          </div>
        </dl>
        {x.hash && code && (
          <a className="rc-code" href={recordOf(network, x.hash)} target="_blank" rel="noreferrer">
            <svg viewBox={`0 0 ${code.size} ${code.size}`} shapeRendering="crispEdges" aria-hidden="true">
              <path d={code.path} fill="currentColor" />
            </svg>
            <span>{t`On Stellar`}</span>
            <b dir="ltr">{short(x.hash)}</b>
            <Out size={17} />
          </a>
        )}
        {x.is !== 'in' ? (
          <div className="or-two">
            <Button quiet onClick={() => handOn(`${site}${linkOf(round)}`, endedSays(round, is, far))}>
              {t`Share`}
            </Button>
            <Button onClick={onNext}>{t`Next round`}</Button>
          </div>
        ) : (
          bets && <Button onClick={onMore}>{t`Add more`}</Button>
        )}
      </div>
      <Torn low />
    </article>
  )
}
