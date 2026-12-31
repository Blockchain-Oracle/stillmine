/**
 * What a round or a trade of theirs does on every other page: the ring round the plus, its row in the menu, and a short note when
 * it's over. Everything here is read from Stellar by the wallet itself, so it goes on when our server is away.
 */
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ROUND, ROUNDS } from '@stillmine/core/config'
import {
  closesAt,
  endsAt,
  isAlone,
  type Round,
  roundName,
  type Side,
  type Sides,
  type Went,
} from '@stillmine/core/rounds/check'
import type { Mine } from '@stillmine/core/rounds/query'
import { paidFor } from '@stillmine/core/rounds/turns'
import { ltr } from '@stillmine/core/say'
import { hasTrades } from '@stillmine/core/trade/query'
import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { useOnline } from '../../data.tsx'
import { useAroundWallet, useHide, useSaved } from '../bindings.tsx'
import { isShown, useOpen } from '../frame.tsx'
import { note } from '../note.tsx'
import { TradeRow, TradesWatched, useStanding } from '../perps/around.tsx'
import { ThingLogo } from '../thing.tsx'
import { outOfPlus } from '../travel.ts'
import { type RoundIs, useRound } from './asks.ts'
import { roundAt } from './at.ts'
import { leftOf, useWhen } from './clock.ts'
import { RingThere, ThereRow, useElsewhere, WatchedThere } from './elsewhere.tsx'
import { useMine } from './mine.ts'
import { slipKey, usdOf } from './slips.ts'
import { type Stands, useStands, useStandsWhen } from './stands.ts'
import { type How, TimeRing } from './time-ring.tsx'
import { nameOf, thingOf } from './words.ts'
import { clockAt, useSums, useWritten } from './written.ts'
import './around.css'

export type In = Mine['rounds'][number]

/** Seconds after its end in which a round is still news. Money that waits longer is on the list of their rounds. */
const NEWS = 3_600
/** Seconds before its start in which the ring runs down. */
const AHEAD = 2 * ROUND.step
/** In its last seconds the plus counts them. */
const LAST = 10
/** Seconds after which their money should have come by itself, and how many times we ask for it, once a minute. */
const [LATE, TRIES] = [120, 30]

/** The rounds their money is in, whichever ends first before the others. */
function useRuns(): In[] {
  const { data } = useMine()
  const all = data?.rounds
  const on = useWhen((now) =>
    (all ?? []).flatMap(({ round }) => (endsAt(round) + NEWS > now ? [roundName(round)] : [])).join(' '),
  )
  return useMemo(() => {
    const names = new Set(on.split(' '))
    return (all ?? [])
      .filter((x) => names.has(roundName(x.round)))
      .sort((a, b) => endsAt(a.round) - endsAt(b.round))
  }, [all, on])
}
/** With money on both sides, it's about the one with more. */
export const sideOf = (stake: Sides): Side => (stake.down > stake.up ? 'down' : 'up')
/** With as much on one as on the other, they're neither ahead nor behind. */
const isEven = (stake: Sides) => stake.up === stake.down

interface Run {
  is: RoundIs
  s: Stands
  side: Side
  how: Exclude<How, 'next'>
  /** Seconds, and what part of the whole that is. */
  left: number
  part: number
}
export function useRun(of: In): Run {
  const is = useRound(of.round)
  return runOf(of, is, useStands(of.round, is))
}
function runOf({ round, stake }: In, is: RoundIs, s: Stands): Run {
  const side = sideOf(stake)
  const runs = s.phase === 'runs'
  const left = Math.max(0, (runs ? endsAt(round) : round.start) - s.now)
  return {
    ...{ is, s, side, left },
    how:
      s.phase === 'asks'
        ? 'asks'
        : typeof s.ahead === 'object' && !isEven(stake)
          ? s.ahead.side === side
            ? 'ahead'
            : 'behind'
          : 'waits',
    part: s.phase === 'asks' ? 1 : Math.min(1, left / (runs ? round.minutes * 60 : AHEAD)),
  }
}

/** Round the plus: how much of it is left, and whether they're ahead. A round has an end, so it goes before a trade. */
export function PlusRing() {
  const [first] = useRuns()
  const [trade] = useStanding()
  const [there] = useElsewhere()
  if (first) return <RingOf key={roundName(first.round)} of={first} />
  if (trade) return <TimeRing part={1} how={trade.how} />
  return there ? <RingThere of={there} /> : null
}
function RingOf({ of }: { of: In }) {
  const is = useRound(of.round)
  // It's on every page, and the price comes three times a second: it's only drawn again for what can be seen of it.
  const seen = useStandsWhen(of.round, is, (now) => {
    const { part, how, left, s } = runOf(of, is, now)
    const secs = s.phase === 'runs' && left > 0 && left <= LAST ? Math.ceil(left) : ''
    return `${how} ${part.toFixed(3)} ${secs}`
  })
  const [how, part, secs] = seen.split(' ') as [Run['how'], string, string]
  return (
    <>
      <TimeRing part={Number(part)} how={how} />
      {secs && (
        <b className="wl-secs" aria-hidden="true">
          {secs}
        </b>
      )}
    </>
  )
}

/** How it stands, in a few words. */
export function useSays(of: In, { is, s, side, how }: Run): string {
  const { far } = useWritten()
  if (s.phase === 'asks') return t`Stellar is deciding`
  if (s.offline || s.stopped !== undefined) return t`Safe on Stellar`
  if (s.phase !== 'runs') return t`Starts at ${clockAt(of.round.start)}`
  if (is.from === undefined) return t`It just started`
  if (typeof s.ahead !== 'object') return t`Too close to call`
  const by = far(s.ahead.by, is.from)
  if (isEven(of.stake)) return s.ahead.side === 'up' ? t`Up by ${by}` : t`Down by ${by}`
  if (how === 'ahead') return t`Ahead by ${by}`
  return side === 'up' ? t`Up needs ${by} more` : t`Down needs ${by} more`
}

/** On top of the plus's menu. `at`: the page under it. */
export function RunRows({ at }: { at: string }) {
  const runs = useRuns()
  const trades = useStanding()
  const there = useElsewhere()
  if (!runs.length && !trades.length && !there.length) return null
  return (
    <div className="wl-runs">
      {runs.map((x) => (
        <RunRow key={roundName(x.round)} of={x} at={at} />
      ))}
      {trades.map((x) => (
        <TradeRow key={x.o.id} of={x} at={at} />
      ))}
      {there.map((x) => (
        <ThereRow key={x.key} of={x} at={at} />
      ))}
    </div>
  )
}
function RunRow({ of, at }: { of: In; at: string }) {
  const { round, stake } = of
  const run = useRun(of)
  const { how, part, left, side, s } = run
  const says = useSays(of, run)
  const { whole } = useSums()
  const hide = useHide()
  const [, go] = useLocation()
  const name = nameOf(round.coin)
  const both = stake.up > 0n && stake.down > 0n
  const sum = hide(whole(usdOf(stake.up + stake.down)))
  return (
    <button
      type="button"
      className="wl-start-row"
      data-start="round"
      onClick={() => outOfPlus(() => go(roundAt(round), { replace: true, state: { from: at } }))}
    >
      <span className="wl-rung">
        <ThingLogo of={{ id: thingOf(round.coin), code: round.coin }} plain />
        <TimeRing {...{ part, how }} />
      </span>
      <span className="sc-what">
        <b>
          {both
            ? t`${name} both ways, ${sum}`
            : side === 'up'
              ? t`${name} up, ${sum}`
              : t`${name} down, ${sum}`}
        </b>
        <small data-tone={how === 'ahead' ? 'in' : how === 'behind' ? 'out' : undefined}>{says}</small>
      </span>
      {s.phase !== 'asks' && <b className="wl-left">{leftOf(left)}</b>}
    </button>
  )
}

/** Watches whatever runs until it's over, wherever they are in the app. */
export function Watches({ here }: { here: boolean }) {
  const { network } = useSaved()
  return (
    <>
      {here && ROUNDS[network] && <RoundsWatched />}
      {here && hasTrades(network) && <TradesWatched />}
      <WatchedThere />
    </>
  )
}

/** The short note about how a round went. `on`: the network it ran on, when that isn't the one they look at. */
export function useTellsRound() {
  const { whole, money } = useSums()
  const hide = useHide()
  return (p: { round: Round; stake: Sides; pot: Sides; went: Went; on?: string; onPress: () => void }) => {
    const { round, stake, pot, went, on, onPress } = p
    const [put, got] = [stake.up + stake.down, paidFor(pot, stake, went)]
    const [by, back] = [got - put, went === 'back' || got === put]
    const [won, lost] = [hide(ltr(`+${money(usdOf(by))}`)), hide(whole(usdOf(-by)))]
    const all = hide(whole(usdOf(put)))
    const name = nameOf(round.coin)
    const coin = on ? t`${on}: ${name}` : name
    note(
      back ? (
        on ? (
          t`${coin}, ${all} is back`
        ) : (
          t`${coin}: ${all} is back`
        )
      ) : by > 0n ? (
        went === 'up' ? (
          <Trans>
            {coin} went up. <b>{won}</b>
          </Trans>
        ) : (
          <Trans>
            {coin} went down. <b>{won}</b>
          </Trans>
        )
      ) : went === 'up' ? (
        t`${coin} went up. ${lost} lost`
      ) : (
        t`${coin} went down. ${lost} lost`
      ),
      {
        mark: <ThingLogo of={{ id: thingOf(round.coin), code: round.coin }} plain />,
        tone: by > 0n ? 'won' : undefined,
        onPress,
      },
    )
  }
}
/** The rounds they're in, until each is over and paid. */
function RoundsWatched() {
  const { data } = useMine()
  /** One that's paid isn't among theirs anymore, and that can be heard before how it went. */
  const [held, setHeld] = useState<readonly In[]>([])
  const told = useRef(new Set<string>())
  useEffect(() => {
    const now = (data?.rounds ?? []).filter((x) => !told.current.has(roundName(x.round)))
    const names = new Set(now.map((x) => roundName(x.round)))
    setHeld((was) => [...now, ...was.filter((x) => !names.has(roundName(x.round)))])
  }, [data])
  const over = useCallback((name: string) => {
    told.current.add(name)
    setHeld((was) => was.filter((x) => roundName(x.round) !== name))
  }, [])
  return held.map((x) => <Watched key={roundName(x.round)} of={x} onOver={over} />)
}
function Watched({ of: { round, stake }, onOver }: { of: In; onOver: (name: string) => void }) {
  const { server } = useAroundWallet()
  const { network, owner, guard } = useSaved()
  const online = useOnline()
  const cache = useQueryClient()
  const open = useOpen()
  const is = useRound(round)
  const { went } = is
  const name = roundName(round)

  // Our server pays everybody by itself. When it's late, asking for one's own money makes it go.
  const late = useWhen((now) => {
    const over = isAlone(is) ? closesAt(round) : endsAt(round)
    return went ? 0 : Math.max(0, Math.min(TRIES, Math.floor((now - over - LATE) / 60) + 1))
  })
  useEffect(() => {
    if (late && online && guard) void server.payRound(network, round, guard).catch(() => undefined)
  }, [late, online, guard, server, network, round])

  const told = useTellsRound()
  const tell = () => {
    const side: Side = (went === 'up' || went === 'down') && stake[went] ? went : sideOf(stake)
    const at = roundAt(round)
    told({
      ...{ round, stake, pot: is, went: went ?? 'back' },
      onPress: () => open(at, { paper: { key: slipKey(round, side), was: at } }),
    })
  }
  const says = useRef(tell)
  says.current = tell
  useEffect(() => {
    if (!went) return
    for (const what of ['rounds', 'home']) void cache.invalidateQueries({ queryKey: [network, owner, what] })
    // Its own page says it by itself.
    if (!isShown(name)) says.current()
    onOver(name)
  }, [went, name, network, owner, cache, onOver])
  return null
}
