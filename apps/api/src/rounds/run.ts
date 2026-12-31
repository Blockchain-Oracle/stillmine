/**
 * Everything about rounds that runs beside the front, in the collector's program: the live price, what happens on
 * Stellar, and our own part. It tells the front each thing it hears, and the front tells it which rooms have people.
 */
import type { Stellar } from '@stillmine/core/chain'
import { connect } from '@stillmine/core/chain'
import { NETWORKS, type NetworkId, ROUND, ROUNDS, type RoundCoin } from '@stillmine/core/config'
import { endsAt, type Point } from '@stillmine/core/rounds/check'
import { KEEPS, type Room, roomIn } from '@stillmine/core/rounds/live'
import { log } from '../log.ts'
import type { Acts } from '../runner/account.ts'
import type { RunnerKeys } from '../runner/keys.ts'
import { ourRounds } from '../runner/rounds.ts'
import { book, Lines, type Priced } from './line.ts'
import { reading } from './read.ts'
import { type Heard, Table } from './table.ts'

export type ToFront =
  | ({ kind: 'price' } & Priced)
  /** `first`: all of it from the beginning, so what was known before is thrown away. */
  | { kind: 'heard'; network: NetworkId; list: Heard[]; first: boolean }
export interface FromFront {
  rooms: Room[]
}

/** Seconds between two looks at Stellar: while somebody waits for something, and otherwise. */
const [SOON, SELDOM] = [2, 15]
const now = () => Date.now() / 1_000

export function runRounds(p: {
  keys?: RunnerKeys | undefined
  /** The account our part is done with, on each network. */
  house: (network: NetworkId) => Acts | undefined
  /** Whoever has the dollars on Testnet. */
  market?: Acts | undefined
  /** The last minutes from somewhere else, for a line that's whole from the start. */
  past: (coin: RoundCoin, since: number) => Promise<Point[]>
}) {
  // Whether the front is still there is found out by itself. A price nobody took isn't worth stopping for.
  const say = (m: ToFront) =>
    void (process.connected && process.send?.(m, undefined, undefined, () => undefined))
  let wanted: NonNullable<ReturnType<typeof roomIn>>[] = []
  process.on('message', (m: FromFront) => {
    if (Array.isArray(m?.rooms)) wanted = m.rooms.flatMap((r) => roomIn(r) ?? [])
  })

  const lines = new Lines()
  const since = now() - KEEPS - ROUND.step
  void Promise.allSettled(
    (Object.keys(ROUND.coins) as RoundCoin[]).map(async (coin) => {
      for (const { at, usd } of await p.past(coin, since)) {
        lines.add(coin, at, usd)
        say({ ...{ kind: 'price', coin, at, usd }, off: 0 })
      }
    }),
  ).then(() => {
    book(lines, (one) => say({ kind: 'price', ...one }))
    for (const id of Object.keys(ROUNDS) as NetworkId[]) follow(connect(NETWORKS[id]))
  })

  const all: { network: NetworkId; at: () => number | undefined }[] = []
  function follow(stellar: Stellar) {
    const network = stellar.network.id
    const read = reading(stellar)
    if (!read) return
    const table = new Table(network)
    const us = p.house(network)
    const ours = us && p.keys && ourRounds(us, p.keys, table, p.market)
    all.push({ network, at: () => ours?.at })
    const here = () => wanted.flatMap((w) => (w.network === network && w.round ? [w.round] : []))
    /** Somebody's money is waiting for a price or for being sent. */
    const waits = () => {
      const t = now()
      return [...table.rounds.values()].some((k) => k.people.size > 0 && t > endsAt(k.round) + SELDOM)
    }
    let [last, reads, known] = [0, false, false]
    const look = async () => {
      reads = true
      last = now()
      try {
        const { list, first } = await read.next()
        if (first) table.clear()
        for (const h of list) {
          table.hear(h)
          if (h.type === 'price') lines.meets(h.coin, h.at, h.usd)
        }
        if (first || list.length) say({ ...{ kind: 'heard', network, list }, first })
        if (first) log('rounds', { network, known: table.rounds.size, address: ours?.address.slice(0, 6) })
        known = true
      } catch (e) {
        log('rounds-unread', { network, why: String((e as Error)?.message ?? e).slice(0, 200) })
      }
      reads = false
    }
    setInterval(() => {
      if (!reads && now() - last >= (here().length || waits() ? SOON : SELDOM)) void look()
      // Without knowing what's there it would put our money in twice.
      if (known) ours?.tick(here())
    }, 1_000)
    setInterval(() => table.tidy(now()), 3_600_000)
  }
  return {
    /** When our part last looked at everything, on every network it has something to do on. */
    get at() {
      const times = all.map((a) => a.at() ?? 0)
      return times.length ? Math.min(...times) : 0
    },
  }
}
