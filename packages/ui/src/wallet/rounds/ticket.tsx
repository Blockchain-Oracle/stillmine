/**
 * A ticket: what they put on one side of one round, how that stands, and what comes of it. The stub keeps its side's
 * colour. On a round's page those that are still going stand in a row.
 */
import { t } from '@lingui/core/macro'
import { endsAt, isAlone, type Round, roundName } from '@stillmine/core/rounds/check'
import { ltr } from '@stillmine/core/say'
import { memo, type ReactNode, type RefObject, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Down, Tick, Up } from '../../icons/bold.tsx'
import { Onward } from '../../icons/bold-market.tsx'
import { ThingLogo } from '../thing.tsx'
import { useRound } from './asks.ts'
import { leftOf } from './clock.ts'
import { asOf, type Slip, usdOf } from './slips.ts'
import { type Stands, useStands } from './stands.ts'
import { nameOf, SHORT, SIDE, thingOf, timesOf } from './words.ts'
import { secondAt, useSums } from './written.ts'

type Is = 'wait' | 'win' | 'lose' | 'won' | 'lost' | 'back' | 'steps'
interface Tells {
  is: Is
  /** How it stands, and the money. */
  says: string
  sum: string
  /** The same sum with a word before it, where there's room for one. */
  long?: string
}
type Sums = ReturnType<typeof useSums>

/** What came of one that's over. */
export function came(slip: Pick<Slip, 'is' | 'put' | 'got'>, { money, whole }: Sums): Tells {
  const [put, got] = [usdOf(slip.put), usdOf(slip.got)]
  if (slip.is === 'won') return { is: 'won', says: t`Won`, sum: ltr(`+${money(got - put)}`) }
  if (slip.is === 'lost') return { is: 'lost', says: t`Lost`, sum: ltr(`−${whole(put)}`) }
  return { is: 'back', says: t`Given back`, sum: whole(put) }
}

export function tells(slip: Slip, s: Stands, sums: Sums): Tells {
  const { put, side, pot } = slip
  const back = sums.whole(usdOf(put))
  if (slip.is !== 'in') return came(slip, sums)
  if (s.phase === 'asks' && !isAlone(pot)) return { is: 'steps', says: t`Stellar is deciding`, sum: '' }
  if (s.offline || s.stopped !== undefined) return { is: 'wait', says: t`Safe on Stellar`, sum: back }
  if (isAlone(pot))
    return {
      is: 'wait',
      says: s.phase === 'bet' ? t`Nobody else yet` : t`Nobody else`,
      sum: t`${back} back`,
    }
  const about = s.phase === 'bet'
  const brings = sums.brings(usdOf(slip.got), about)
  const pays = {
    sum: about ? t`about ${brings}` : brings,
    long: about ? t`pays about ${brings}` : t`pays ${brings}`,
  }
  if (s.phase === 'bet' || s.phase === 'made')
    return { is: 'wait', says: t`Starts in ${leftOf(slip.round.start - s.now)}`, ...pays }
  if (typeof s.ahead !== 'object')
    return { is: 'wait', says: t`Ends in ${leftOf(endsAt(slip.round) - s.now)}`, ...pays }
  return s.ahead.side === side
    ? { is: 'win', says: t`Winning`, sum: brings }
    : { is: 'lose', says: t`Losing`, sum: sums.whole(0) }
}

/** `here`: the round on the page, so only another coin or another length has to be said. */
export const Ticket = memo(
  ({ slip, here, onPress }: { slip: Slip; here?: Round; onPress?: (() => void) | undefined }) => {
    const { round, side } = slip
    const is = useRound(round)
    const s = useStands(round, is)
    const sums = useSums()
    const now = tells(asOf(slip, is), s, sums)
    const Icon = side === 'up' ? Up : Down
    const put = sums.whole(usdOf(slip.put))
    const other: ReactNode =
      here && round.coin !== here.coin ? (
        <ThingLogo of={{ id: thingOf(round.coin), code: round.coin }} plain />
      ) : here && round.minutes !== here.minutes ? (
        <em>{SHORT[round.minutes]}</em>
      ) : undefined
    const box = useRef<HTMLButtonElement>(null)
    useGrows(box, now.is === 'steps')
    const inside = (
      <>
        <span className="tk-stub">
          <Icon size={20} />
          <b>{put}</b>
        </span>
        {now.is === 'steps' ? (
          <Steps r={round} s={s} />
        ) : (
          <>
            <span className="tk-says">
              {other}
              <b>{now.says}</b>
            </span>
            <span className="tk-sum">
              {now.long && <b className="tk-long">{now.long}</b>}
              <b className={now.long && 'tk-short'}>{now.sum}</b>
              {onPress && <Onward size={14} />}
            </span>
          </>
        )}
      </>
    )
    const about = t`${put} on ${nameOf(round.coin)}, ${SIDE[side]}, ${timesOf(round)}`
    return (
      <div className="tk" data-side={side} data-is={now.is}>
        <button
          ref={box}
          type="button"
          className="tk-body"
          disabled={!onPress}
          aria-label={`${about}. ${now.says} ${now.long ?? now.sum}`}
          onClick={onPress}
        >
          {inside}
        </button>
      </div>
    )
  },
)

/** Its height is as tall as what it says, and moves there. */
function useGrows(box: RefObject<HTMLElement | null>, tall: boolean) {
  const was = useRef<number>(undefined)
  // biome-ignore lint/correctness/useExhaustiveDependencies: another state is another height
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const [from, to] = [was.current, el.offsetHeight]
    was.current = to
    if (from && Math.abs(from - to) > 1)
      el.animate([{ height: `${from}px` }, { height: `${to}px` }], {
        ...{ duration: 320, easing: 'cubic-bezier(.22,1,.36,1)' },
      })
  }, [tall])
}

/** The time is up. Three things happen, one after the other, and each says when. */
function Steps({ r, s }: { r: Round; s: Stands }) {
  const [priced, setPriced] = useState<number>()
  // Only what was seen happening has a time.
  const late = useRef(s.ended)
  if (s.ended && !late.current && priced === undefined) setPriced(s.now)
  const all: [string, number | undefined][] = [
    [r.minutes === 5 ? t`The five minutes are over` : t`The time is over`, endsAt(r)],
    [t`Stellar gets the price`, s.ended ? (priced ?? 0) : undefined],
    [t`Money goes to the winners`, undefined],
  ]
  const next = all.findIndex(([, at]) => at === undefined)
  return (
    <span className="tk-steps">
      {all.map(([says, at], i) => (
        <span key={says} data-done={at !== undefined || undefined} data-now={i === next || undefined}>
          <i>{at !== undefined && <Tick size={12} />}</i>
          {says}
          <em>{at ? secondAt(at) : ''}</em>
        </span>
      ))}
    </span>
  )
}

/** On the page stand all that are still going, and those that ended in the round they're looking at. */
export function shownOf(slips: readonly Slip[], here: Round): Slip[] {
  const name = roundName(here)
  return slips
    .filter((x) => x.is === 'in' || roundName(x.round) === name)
    .sort((a, b) => endsAt(a.round) - endsAt(b.round) || (a.side === b.side ? 0 : a.side === 'up' ? -1 : 1))
}
/** Where a new one comes from, until it's in its place. */
export interface Landing {
  key: string
  from: DOMRect
}
export function Tickets({
  slips,
  here,
  lands,
  onTicket,
}: {
  slips: readonly Slip[]
  here: Round
  lands?: Landing | undefined
  onTicket: (key: string) => void
}) {
  const shown = useMemo(() => shownOf(slips, here), [slips, here])
  const row = useRef<HTMLDivElement>(null)
  // biome-ignore lint/correctness/useExhaustiveDependencies: once for each that comes
  useLayoutEffect(() => {
    const i = shown.findIndex((x) => x.key === lands?.key)
    const el = row.current?.querySelectorAll<HTMLElement>('.tk')[i]
    if (!lands || !el) return
    row.current?.scrollTo({ left: el.offsetLeft - 16 })
    const to = el.getBoundingClientRect()
    const [x, y] = [lands.from.left - to.left, lands.from.top - to.top]
    el.animate(
      [
        { transform: `translate(${x}px, ${y}px)`, zIndex: 9 },
        { transform: 'none', zIndex: 9 },
      ],
      { duration: 460, easing: 'cubic-bezier(.3,1.1,.4,1)' },
    )
  }, [lands])
  if (!shown.length) return null
  return (
    <div ref={row} className="tk-row" data-many={shown.length > 1 || undefined}>
      {shown.map((x) => (
        <Ticket key={x.key} slip={x} here={here} onPress={() => onTicket(x.key)} />
      ))}
    </div>
  )
}
