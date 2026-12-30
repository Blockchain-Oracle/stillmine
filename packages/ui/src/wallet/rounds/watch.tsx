/** What a round's page is about: the price and the ring over the graph, how long a round is, and a line or candles. */
import { t } from '@lingui/core/macro'
import { ROUND } from '@stillmine/core/config'
import { type Round, roundName, type Side } from '@stillmine/core/rounds/check'
import { useEffect, useRef, useState } from 'react'
import { useAroundWallet } from '../bindings.tsx'
import { useKept } from '../frame.tsx'
import { Looks } from '../market/graph.tsx'
import { timeOf } from '../market/when.ts'
import { type RoundIs, useLine, usePast, useStopped } from './asks.ts'
import { Board } from './board.tsx'
import { makeRoundGraph, type RoundGraph, type Seen } from './drawing.ts'
import { Clock, Price } from './price.tsx'
import { longOf, nameOf, SHORT } from './words.ts'
import { clockAt, dayAt, secondAt, useWritten } from './written.ts'

const DAY = 86_400

export function Watch({
  r,
  is,
  pick,
  tint,
  onLength,
  onSide,
}: {
  r: Round
  is: RoundIs
  /** The coin's own colour. */
  tint: string
  /** The side they're putting something on: that half of what's to come is lit. */
  pick: Side | undefined
  onLength: (minutes: number) => void
  onSide: (side: Side) => void
}) {
  const [seen, setSeen] = useState<Seen>()
  const [kind, setKind] = useKept<'line' | 'bars'>('look', 'line')
  const name = roundName(r)
  // biome-ignore lint/correctness/useExhaustiveDependencies: another round has another line
  useEffect(() => setSeen(undefined), [name])
  return (
    <>
      <div className="ud-top">
        <Price {...{ r, is, seen }} />
        <Clock {...{ r, is }} />
      </div>
      <div className="ud-pick" dir="ltr">
        <div className="ud-long" role="radiogroup" aria-label={t`How long it runs`}>
          {ROUND.minutes.map((m) => (
            // biome-ignore lint/a11y/useSemanticElements: the phone's app draws them too
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={m === r.minutes}
              aria-label={longOf(m)}
              onClick={() => onLength(m)}
            >
              {SHORT[m]}
            </button>
          ))}
        </div>
        <Looks is={kind} onPick={setKind} />
      </div>
      <Plot {...{ r, is, pick, tint, kind, seen, onSide }} onSeen={setSeen} />
    </>
  )
}

function Plot({
  r,
  is,
  pick,
  tint,
  kind,
  seen,
  onSeen,
  onSide,
}: {
  r: Round
  is: RoundIs
  pick: Side | undefined
  tint: string
  kind: 'line' | 'bars'
  seen: Seen | undefined
  onSeen: (seen: Seen | undefined) => void
  onSide: (side: Side) => void
}) {
  const { wallet } = useAroundWallet()
  const { bare, rate, price } = useWritten()
  const line = useLine(r.coin)
  const stopped = useStopped(r.coin)
  const { from, to } = is
  const { past, bars, moves } = usePast(r, kind, { from, to })
  const graph = useRef<RoundGraph>(undefined)
  // A day's round starts and ends at the same hour, so its two ends say the day.
  const ends = r.minutes < 1_440 ? clockAt : dayAt
  const now = useRef({ bare, rate, ends, onSeen, onSide })
  now.current = { bare, rate, ends, onSeen, onSide }
  useEffect(() => {
    const live = () => wallet.rooms.price(r.coin)
    graph.current?.set({ round: r, kind, live, past, bars, from, to, pick, moves, stopped })
  }, [wallet, r, kind, past, bars, from, to, pick, moves, stopped])
  // Its colour can come after the first drawing.
  // biome-ignore lint/correctness/useExhaustiveDependencies: another colour
  useEffect(() => graph.current?.recolour(), [tint])
  // The line grows in place, so it's told each time something was said.
  const heard = line?.heard
  // biome-ignore lint/correctness/useExhaustiveDependencies: each new price
  useEffect(() => graph.current?.wake(), [heard])
  return (
    <Board
      className="ud-plot"
      at={graph}
      label={t`Price of ${nameOf(r.coin)} over time`}
      says={seen ? `${price(seen.usd)}, ${secondAt(seen.at)}` : ''}
      parts={PARTS}
      make={(on) =>
        makeRoundGraph({
          ...on,
          says: (at) => now.current.onSeen(at),
          picks: (side) => now.current.onSide(side),
          now: wallet.rooms.now,
          bare: (usd) => now.current.bare(usd),
          rate: () => now.current.rate,
          time: (at, long) =>
            long ? (long < DAY ? clockAt(at) : timeOf(at * 1_000, long * 1_000)) : now.current.ends(at),
          words: () => ({
            ...{
              about: t({
                message: 'About',
                context: 'Over a price that isn’t settled yet: around this much',
              }),
              beat: t`To beat`,
              ended: t`Ended`,
            },
            ...{ win: t`You win`, here: t`You win here` },
          }),
        })
      }
    />
  )
}
const PARTS = ['past']
