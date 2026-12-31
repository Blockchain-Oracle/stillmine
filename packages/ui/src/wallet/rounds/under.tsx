/** The row under the graph: who is in, and the round that runs beside the one that takes bets. */
import { plural, t } from '@lingui/core/macro'
import { endsAt, type Phase, type Round, roundName, type Sides } from '@stillmine/core/rounds/check'
import { liveRound, phaseOf } from '@stillmine/core/rounds/turns'
import { useMemo, useRef } from 'react'
import { Onward } from '../../icons/bold-market.tsx'
import { useNames, useSaved } from '../bindings.tsx'
import { Face } from '../face.tsx'
import { useSlide } from '../slide.ts'
import type { RoundIs } from './asks.ts'
import { useWhen } from './clock.ts'
import type { Slip } from './slips.ts'

const WORDS: Record<Phase, () => string> = {
  bet: () => t({ message: 'Next', context: 'The next round, beside the one that runs' }),
  made: () => t`Starting`,
  runs: () => t`Live`,
  asks: () => t`Ended`,
}

export function Strip({
  r,
  next,
  slips,
  onGo,
}: {
  r: Round
  next: Round
  slips: readonly Slip[]
  /** Nothing: whichever takes bets, from now on. */
  onGo: (r: Round | undefined) => void
}) {
  const { coin, minutes } = r
  const isNext = r.start === next.start
  const live = useWhen((now) => liveRound(coin, minutes, now).start)
  const first = useMemo(() => (isNext ? { coin, minutes, start: live } : r), [isNext, coin, minutes, live, r])
  const phase = useWhen((now) => phaseOf(first, now))
  const box = useRef<HTMLDivElement>(null)
  const words = WORDS[phase]()
  useSlide(box, '[aria-pressed="true"]', `${isNext} ${words}`)
  const one = (of: Round, says: string, on: boolean, to: Round | undefined) => (
    <button type="button" aria-pressed={on} onClick={() => onGo(to)}>
      {says}
      {slips
        .filter((x) => roundName(x.round) === roundName(of))
        .map((x) => (
          <i key={x.key} data-side={x.side} />
        ))}
    </button>
  )
  return (
    <fieldset ref={box as never} className="ud-which" aria-label={t`Which round`}>
      <i />
      {one(first, words, !isNext, first)}
      {one(next, WORDS.bet(), isNext, undefined)}
    </fieldset>
  )
}

/** Faces that fit beside the number. */
const FACES = 4
export function Faces({ r, is, mine, onPress }: { r: Round; is: RoundIs; mine: Sides; onPress: () => void }) {
  const { owner } = useSaved()
  const names = useNames()
  const over = useWhen((now) => now > endsAt(r))
  // Once it's paid nothing of theirs is in it any more, and they were still one of them.
  const me = mine.up + mine.down > 0n || is.faces.includes(owner)
  const others = is.faces.filter((a) => a !== owner)
  const shown = me ? [owner, ...others.slice(0, FACES - 1)] : others.slice(0, FACES)
  // Our server counts them, and their own bet can be there before it says so.
  const many = Math.max(is.many, shown.length)
  if (!is.known) return <span className="ghost ud-who" />
  return (
    <button type="button" className="ud-who" onClick={onPress}>
      {many > 0 && (
        <span className="ud-faces">
          {shown.map((a) => (
            <Face key={a} of={a} name={names(a)} size={26} />
          ))}
        </span>
      )}
      <b>{many ? plural(many, { one: '# person', other: '# people' }) : over ? t`Nobody` : t`Nobody yet`}</b>
      <Onward size={14} />
    </button>
  )
}
