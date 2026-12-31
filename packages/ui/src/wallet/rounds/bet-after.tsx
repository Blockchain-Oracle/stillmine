/** After the slide: it's on its way, it's in and comes out as a ticket, or the round closed first. */
import { t } from '@lingui/core/macro'
import { type Action, look, needsLastLook, whyFailed } from '@stillmine/core/flow'
import { closesAt, nextRound, type Round, type Side } from '@stillmine/core/rounds/check'
import { locale } from '@stillmine/core/say'
import { ON_ITS_WAY, WHY } from '@stillmine/core/words'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { useOnline } from '../../data.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useNow } from '../bindings.tsx'
import { useShows } from '../frame.tsx'
import { tap } from '../landing.ts'
import { End } from '../market/after.tsx'
import { note } from '../note.tsx'
import { fixSwap, whySwap } from '../swap/says.ts'
import { ThingLogo } from '../thing.tsx'
import { type Slip, usdOf } from './slips.ts'
import { Ticket } from './ticket.tsx'
import { nameOf, SIDE, thingOf, timesOf } from './words.ts'
import { clockAt, useSums } from './written.ts'

/** How far the ring is after each step. */
const [ASKS, CHECKS, SENDS] = [0.03, 0.45, 0.85]
/** The ticket is looked at for this long before it goes to its place, in milliseconds. */
const LOOKS = 2_100

interface AfterOf {
  /** Missing while a place for dollars is still being made. */
  a: Action | undefined
  round: Round
  side: Side
  puts: bigint
  /** It closed before anything was sent. */
  late: boolean
  slip: Slip | undefined
  /** On a computer, where the ticket's place is beside this. */
  wide: boolean
  onAgain: () => void
  onNext: () => void
  /** `from`: where the ticket stood, so it goes to its place from there. */
  onDone: (from?: DOMRect) => void
  onClose: (() => void) | undefined
}

export function After(p: AfterOf) {
  const { a, round, side, wide } = p
  const online = useOnline()
  const { whole } = useSums()
  const now = useNow(500)
  useShows(a?.id)
  // What they said yes to is in the action. The tray may be on something else by now.
  const w = a?.what.kind === 'bet' ? a.what : undefined
  const of = w?.round ?? round
  const [put, on, name] = [whole(usdOf(BigInt(w?.puts ?? p.puts))), SIDE[w?.side ?? side], nameOf(of.coin)]
  /** Their yes. Making a place for their first dollars comes before the bet itself, and is part of the wait. */
  const [from] = useState(() => a?.at ?? Date.now())
  const logo = <ThingLogo of={{ id: thingOf(of.coin), code: of.coin }} plain />
  const why = a?.state === 'failed' ? whyFailed(a) : undefined
  if (p.late || why === 'round-closed') return <Late {...{ logo, of }} onNext={p.onNext} onDone={p.onDone} />
  if (a && why)
    return (
      <End
        logo={logo}
        title={
          why === 'price-moved' ? WHY[why] : needsLastLook(a) ? ON_ITS_WAY.unsent.title : t`Didn’t go through`
        }
        says={[
          why !== 'price-moved' && `${whySwap(a.no ?? { code: why })}.`,
          needsLastLook(a) ? t`Your money hasn’t moved.` : t`Your money didn’t move.`,
          a.no && fixSwap(a.no),
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <div className="or-two">
          <Button quiet onClick={() => p.onDone()}>{t`Not now`}</Button>
          <Button onClick={p.onAgain}>{t`Try again`}</Button>
        </div>
      </End>
    )
  if (a?.state === 'done') return <In {...{ from, wide }} slip={p.slip} onDone={p.onDone} />
  const seen = a && look(a, now, online)
  const waits = seen && ['offline', 'unsent', 'still', 'slow'].includes(seen)
  return (
    <End
      logo={logo}
      done={a ? (a.sent ? SENDS : CHECKS) : ASKS}
      title={waits && seen !== 'slow' ? ON_ITS_WAY[seen].title : t`Putting ${put} on ${on}`}
      says={
        waits && seen !== 'slow'
          ? (ON_ITS_WAY[seen].note ?? '')
          : a
            ? `${name}, ${timesOf(of)}`
            : t`Making a place for USDC in your wallet. About 30 seconds, so keep this page open.`
      }
      onClose={a && p.onClose}
    >
      {seen === 'slow' && <p className="or-step">{t`Taking longer than usual`}</p>}
    </End>
  )
}

function Late({
  logo,
  of,
  onNext,
  onDone,
}: {
  logo: ReactNode
  of: Round
  onNext: () => void
  onDone: () => void
}) {
  const { wallet } = useAroundWallet()
  const next = nextRound(of.coin, of.minutes, wallet.rooms.now())
  return (
    <End
      logo={logo}
      title={t`That one just closed`}
      says={t`Nothing left your wallet. The next one takes bets until ${clockAt(closesAt(next))}.`}
    >
      <div className="or-two">
        <Button quiet onClick={() => onDone()}>{t`Not now`}</Button>
        <Button onClick={onNext}>{t`Take the next one`}</Button>
      </div>
    </End>
  )
}

/** It's in: the ticket comes out of its slot, is looked at, and goes to its place. */
function In({
  from: yes,
  slip,
  wide,
  onDone,
}: {
  from: number
  slip: Slip | undefined
  wide: boolean
  onDone: (from?: DOMRect) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const [took] = useState(() =>
    new Intl.NumberFormat(locale(), { maximumFractionDigits: 1, minimumFractionDigits: 1 }).format(
      (Date.now() - yes) / 1_000,
    ),
  )
  const ends = useRef(onDone)
  ends.current = onDone
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when it's in
  useEffect(() => {
    tap()
    const from = () => box.current?.getBoundingClientRect()
    if (wide) {
      note(t`You’re in, in ${took} seconds`)
      ends.current(from())
      return
    }
    const id = setTimeout(() => ends.current(from()), LOOKS)
    return () => clearTimeout(id)
  }, [])
  return (
    <div className="or or-end ud-in" role="status">
      <h3>{t`You’re in`}</h3>
      <div className="ud-slot">
        <i />
        <div>
          <div ref={box} className="ud-out">
            {slip && <Ticket slip={slip} here={slip.round} />}
          </div>
        </div>
      </div>
      <p>{t`In ${took} seconds, and we paid the fee`}</p>
    </div>
  )
}
