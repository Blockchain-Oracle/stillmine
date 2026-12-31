/** The top of a round's page: what the coin costs, the round in one sentence, and the ring with the time that's left. */
import { t } from '@lingui/core/macro'
import { ROUND } from '@stillmine/core/config'
import type { Phase, Round } from '@stillmine/core/rounds/check'
import { phaseOf, turnsAt } from '@stillmine/core/rounds/turns'
import { useEffect, useMemo, useRef } from 'react'
import { Down, Minus, Up } from '../../icons/bold.tsx'
import { useAroundWallet } from '../bindings.tsx'
import { Digits } from '../digits.tsx'
import type { RoundIs } from './asks.ts'
import { Board } from './board.tsx'
import { briefly, leftOf } from './clock.ts'
import type { Seen } from './drawing.ts'
import { makeRing, type RingIs, type RoundRing } from './ring.ts'
import { sentence, useStands } from './stands.ts'
import { SIDE } from './words.ts'
import { secondAt, useWritten } from './written.ts'

/** Longer than this many signs, and the price is written smaller. */
const LONG = 8
const MARKS = /[\u200e\u200f\u061c\u2066-\u2069]/g

/** `seen`: a finger is on the graph there, so that's what stands here. */
export function Price({ r, is, seen }: { r: Round; is: RoundIs; seen: Seen | undefined }) {
  const s = useStands(r, is)
  const { price, far } = useWritten()
  const usd = seen?.usd ?? s.usd
  const says = usd === undefined ? '' : price(usd)
  const plain = says.replace(MARKS, '')
  const signs = useMemo(() => [...plain].map((sign) => ({ is: sign })), [plain])
  const text = seen ? secondAt(seen.at) : sentence(r, s, is, far).text
  // Only another sentence comes in anew. The same one with another number just changes.
  const wording = text.replace(/\p{N}/gu, '')
  return (
    <div className="ud-price">
      <p className="ud-big" data-long={plain.length > LONG || undefined}>
        {says ? (
          <>
            <span className="sr-only">{says}</span>
            <Digits signs={signs} still={!!seen} />
          </>
        ) : (
          <span className="ghost" />
        )}
      </p>
      <p key={wording} className="ud-say">
        {text}
      </p>
    </div>
  )
}

const UNTIL: Record<Phase, () => string> = {
  bet: () => t`to bet`,
  made: () => t`to start`,
  runs: () => t`to go`,
  asks: () => t`deciding`,
}
/** More signs than this and the time inside it is written smaller. */
const WIDE = 5

/** How much of the ring is there: of an hour at most, because the last minutes to bet are the ones that count. */
function fullOf(r: Round, now: number): number {
  const phase = phaseOf(r, now)
  const left = turnsAt(r, now) - now
  const long = r.minutes * 60
  const of = { bet: Math.min(long, 3_600), made: ROUND.step, runs: long, asks: 1 }[phase]
  const part = Math.max(0, Math.min(1, left / of))
  return phase === 'made' ? 1 - part : phase === 'asks' ? 1 : part
}

export function Clock({ r, is }: { r: Round; is: RoundIs }) {
  const { wallet } = useAroundWallet()
  const s = useStands(r, is)
  const ring = useRef<RoundRing>(undefined)
  const lead = typeof s.ahead === 'object' ? s.ahead.side : undefined
  const way = s.ended ? s.went : s.phase === 'runs' ? lead : undefined
  const shows = (): RingIs => {
    const now = wallet.rooms.now()
    return {
      full: s.ended ? 1 : fullOf(r, now),
      parts: s.phase === 'made',
      turns: s.phase === 'asks' && !s.ended && is.went !== 'back',
      way,
    }
  }
  const reads = useRef(shows)
  reads.current = shows
  // biome-ignore lint/correctness/useExhaustiveDependencies: it stands otherwise as soon as one of these does
  useEffect(() => ring.current?.wake(), [r, s.phase, s.ended, way])
  const left = s.phase === 'asks' ? '' : leftOf(turnsAt(r, s.now) - s.now)
  const short = s.phase === 'asks' ? '' : briefly(turnsAt(r, s.now) - s.now)
  const Icon = s.went === 'up' ? Up : s.went === 'down' ? Down : Minus
  const over = s.ended || is.went === 'back'
  const word = over ? (s.pays ? t`paying` : s.went ? SIDE[s.went] : t`even`) : UNTIL[s.phase]()
  return (
    <div className="ud-clock" role="timer" aria-label={left ? `${left} ${word}` : word}>
      <span className="ud-ring">
        <Board className="ud-weave" make={(on) => makeRing(on, () => reads.current())} at={ring} />
        <b data-long={short.length > WIDE || undefined} data-way={over ? s.went : undefined}>
          {over ? <Icon size={26} /> : short}
        </b>
      </span>
      <small aria-hidden="true">{word}</small>
    </div>
  )
}
