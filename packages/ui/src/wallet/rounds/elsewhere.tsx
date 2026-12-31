/**
 * What still runs on the network they aren't looking at. The ring says which one, the plus's menu leads there, and a short note
 * says how it went.
 */
import { t } from '@lingui/core/macro'
import { NETWORKS, ROUNDS } from '@stillmine/core/config'
import { endsAt, roundName } from '@stillmine/core/rounds/check'
import { mineQuery } from '@stillmine/core/rounds/query'
import { type Open, thingIdOf } from '@stillmine/core/trade/check'
import { byItself } from '@stillmine/core/trade/ended'
import { hasTrades, tradesQuery } from '@stillmine/core/trade/query'
import { type Saved, walletId } from '@stillmine/core/wallet'
import { useQueries, useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { useAroundWallet, useSaved, useWallet } from '../bindings.tsx'
import { goNext } from '../messages/next.tsx'
import { useTellsTrade } from '../perps/around.tsx'
import { perpAt } from '../perps/at.ts'
import { timesNow } from '../perps/sums.ts'
import { titleOf } from '../perps/words.ts'
import { ThingLogo } from '../thing.tsx'
import { outOfPlus } from '../travel.ts'
import { type In, sideOf, useTellsRound } from './around.tsx'
import { roundAt } from './at.ts'
import { slipKey } from './slips.ts'
import { TimeRing } from './time-ring.tsx'
import { nameOf, thingOf } from './words.ts'

/** So many addresses of theirs there are looked after. */
const MOST = 3
/** Milliseconds between two looks while something runs there. Otherwise once, when the app opens. */
const [LOOKS, IDLE] = [30_000, 600_000]
/** Seconds after its end in which a round is still running for us: its money is on the way. */
const NEWS = 3_600
/** Milliseconds one that's gone may take to be known at our server. */
const KNOWN = 180_000

const roundsOf = (w: Saved) => ({
  ...mineQuery(w.network, w.owner, w.guard),
  staleTime: IDLE,
  refetchInterval: ({ state }: { state: { data?: { rounds: In[] } } }) =>
    state.data?.rounds.length ? LOOKS : (false as const),
})
const tradesOf = (w: Saved) => ({
  ...tradesQuery(w.network, w.owner, w.guard),
  staleTime: IDLE,
  refetchInterval: ({ state }: { state: { data?: { open: Open[] } } }) =>
    state.data?.open.length ? LOOKS : (false as const),
})
function useTheirs(): Saved[] {
  const { wallets } = useWallet()
  const { network } = useSaved()
  return useMemo(
    () => wallets.filter((w) => w.network !== network && w.guard).slice(0, MOST),
    [wallets, network],
  )
}

type Runs = { w: Saved; key: string } & ({ round: In } | { trade: Open })
export function useElsewhere(): Runs[] {
  const theirs = useTheirs()
  const rounds = useQueries({ queries: theirs.map(roundsOf) })
  const trades = useQueries({ queries: theirs.map(tradesOf) })
  const now = Date.now() / 1_000
  return theirs.flatMap((w, i) => [
    ...(rounds[i]?.data?.rounds ?? [])
      .filter((x) => endsAt(x.round) + NEWS > now)
      .map((round) => ({ w, key: walletId(w) + roundName(round.round), round })),
    ...(trades[i]?.data?.open ?? []).map((trade) => ({ w, key: walletId(w) + trade.id, trade })),
  ])
}

/** Round the plus while nothing runs here. */
export const RingThere = ({ of }: { of: Runs }) => (
  <>
    <TimeRing part={1} how="waits" />
    <small className="wl-there">{NETWORKS[of.w.network].name}</small>
  </>
)

/** Its row in the menu. Their wallet there opens with it. */
export function ThereRow({ of, at }: { of: Runs; at: string }) {
  const [, go] = useLocation()
  const { w } = of
  const on = NETWORKS[w.network].name
  const { id, code, name, to, state } = 'round' in of ? betOf(of.round) : longOf(of.trade)
  return (
    <button
      type="button"
      className="wl-start-row"
      data-start="there"
      onClick={() =>
        outOfPlus(() => {
          go(at, { replace: true })
          goNext({ to, ...(state && { state }), of: { network: w.network, owner: w.owner } })
        })
      }
    >
      <span className="wl-rung">
        <ThingLogo of={{ id, code }} plain />
        <TimeRing part={1} how="waits" />
      </span>
      <span className="sc-what">
        <b>{name}</b>
        <small>{t`On ${on}`}</small>
      </span>
    </button>
  )
}
function betOf({ round, stake }: In) {
  const name = nameOf(round.coin)
  const both = stake.up > 0n && stake.down > 0n
  return {
    ...{ id: thingOf(round.coin), code: round.coin, to: roundAt(round), state: undefined },
    name: both ? t`${name} both ways` : sideOf(stake) === 'up' ? t`${name} up` : t`${name} down`,
  }
}
const longOf = (o: Open) => ({
  ...{ id: thingIdOf(o.on), code: o.on, to: perpAt(o.on), state: { trade: o.id } },
  name: titleOf({ ...o, times: timesNow(o) }),
})

/** Says how whatever ran there went, wherever they are in the app. */
export const WatchedThere = () => useTheirs().map((w) => <There key={walletId(w)} w={w} />)
function There({ w }: { w: Saved }) {
  const { server } = useAroundWallet()
  const { network, owner, guard } = w
  const { data: mine } = useQuery({ ...roundsOf(w), enabled: !!ROUNDS[network] })
  const { data: trades } = useQuery(tradesOf(w))
  const [gone, setGone] = useState<readonly { o: Open; at: number }[]>([])
  const { data: ended } = useQuery({
    queryKey: [network, owner, 'ended'],
    queryFn: ({ signal }) => server.ended(network, guard, signal),
    ...{ enabled: gone.length > 0 && hasTrades(network), refetchInterval: 2_000 },
  })
  const of = { network, owner }
  const on = NETWORKS[network].name

  const told = useTellsRound()
  const were = useRef<ReadonlySet<string>>(undefined)
  const round = (x: In) => {
    const { went } = x.pot
    if (!went) return
    const side = went !== 'back' && x.stake[went] ? went : sideOf(x.stake)
    const to = roundAt(x.round)
    const state = { paper: { key: slipKey(x.round, side), was: to } }
    told({ ...x, went, on, onPress: () => goNext({ to, state, of }) })
  }
  const trade = useTellsTrade()
  const says = useRef({ round, trade })
  says.current = { round, trade }
  useEffect(() => {
    if (!mine) return
    for (const x of mine.ended ?? []) if (were.current?.has(roundName(x.round))) says.current.round(x)
    were.current = new Set(mine.rounds.map((x) => roundName(x.round)))
  }, [mine])

  const had = useRef<readonly Open[]>(undefined)
  useEffect(() => {
    if (!trades) return
    const lost = (had.current ?? []).filter((x) => !trades.open.some((o) => o.id === x.id && o.by === x.by))
    had.current = trades.open
    if (lost.length) setGone((was) => [...was, ...lost.map((o) => ({ o, at: Date.now() }))])
  }, [trades])
  // biome-ignore lint/correctness/useExhaustiveDependencies: when it's known how one ended
  useEffect(() => {
    if (!gone.length) return
    const known = gone.flatMap(({ o }) => ended?.find((e) => e.id === o.id && e.by === o.by && !e.left) ?? [])
    for (const e of known)
      if (byItself(e))
        says.current.trade(e, {
          on,
          onPress: () => goNext({ to: perpAt(e.on), state: { slip: e.hash }, of }),
        })
    const now = Date.now()
    const waits = gone.filter(({ o, at }) => now - at < KNOWN && !known.some((e) => e.id === o.id))
    if (waits.length !== gone.length) setGone(waits)
  }, [gone, ended])
  return null
}
