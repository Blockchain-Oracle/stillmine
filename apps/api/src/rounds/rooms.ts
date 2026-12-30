/**
 * The rooms of the live line. A page says which ones it's in, and hears the price and its round for as long as it's
 * there. A price that a slow line misses is gone, because the next one comes at once. News about money goes another way,
 * in `live.ts`, and is never left out.
 */
import type { NetworkId, RoundCoin } from '@stillmine/core/config'
import { closesAt, type Round, roundName } from '@stillmine/core/rounds/check'
import { type Room, type RoomMessage, roomIn, roundRoom } from '@stillmine/core/rounds/live'
import { Lines } from './line.ts'
import type { FromFront, ToFront } from './run.ts'
import { type Bettor, type Heard, Table } from './table.ts'

export interface RoomLine {
  send(text: string): void
  /** The line itself, which knows how much of what we said hasn't left yet. */
  raw?: { bufferedAmount?: number } | undefined
}
/** More rooms than any page of ours is in. */
const MOST = 8
/** Lines told in one go. After that, whatever else waits has its turn. */
const PART = 200
/** Bytes that may wait on a line before it's left out of the next price. */
const SLOW = 16_384
/** A round that changes again and again is told about this often, in milliseconds. */
const PACE = 500

const inside = new Map<Room, Set<RoomLine>>()
const rooms = new Map<RoomLine, Set<Room>>()
const lines = new Lines()
const tables = new Map<NetworkId, Table>()
const tableOf = (network: NetworkId) => {
  const t = tables.get(network) ?? new Table(network)
  tables.set(network, t)
  return t
}
const changed = new Set<Room>()
const hears = new Set<(network: NetworkId, h: Heard, who?: Bettor) => void>()
let saying: ((m: FromFront) => void) | undefined
/** Told in a moment, together with whatever else changes until then. */
let soon = false

const now = () => Date.now()
function inParts(to: RoomLine[], text: string) {
  for (const line of to.slice(0, PART)) if ((line.raw?.bufferedAmount ?? 0) < SLOW) line.send(text)
  if (to.length > PART) setImmediate(inParts, to.slice(PART), text)
}
const tell = (room: Room, m: RoomMessage) => {
  const to = inside.get(room)
  if (to?.size) inParts([...to], JSON.stringify(m))
}
const roundNow = (network: NetworkId, round: Round): RoomMessage => ({
  ...{ type: 'round', network, round: tableOf(network).now(round), now: now() },
})
/** What somebody hears when they come in. */
function first(line: RoomLine, room: Room) {
  const it = roomIn(room)
  if (!it) return
  if (it.round && it.network) return line.send(JSON.stringify(roundNow(it.network, it.round)))
  const points = (lines.points.get(it.coin) ?? []).map((p) => [p.at, p.usd] as [number, number])
  const m: RoomMessage = {
    ...{ type: 'line', coin: it.coin, points },
    off: off.get(it.coin) ?? 0,
    now: now(),
  }
  line.send(JSON.stringify(m))
}
const off = new Map<RoundCoin, number>()

/** Rounds that only stand in somebody's list, until betting closes. They're offered to them, so they aren't left empty. */
const listed = new Map<Room, number>()
const says = () => {
  for (const [room, until] of listed) if (until < now() / 1_000) listed.delete(room)
  saying?.({ rooms: [...new Set([...inside.keys(), ...listed.keys()])] })
}

export const roundRooms = {
  lists(network: NetworkId, rounds: readonly Round[]) {
    const was = listed.size
    for (const r of rounds) listed.set(roundRoom(network, r), closesAt(r))
    if (listed.size !== was) says()
  },
  /** Replaces where this line is. Said again and again to keep it awake, so only a new room gets an answer. */
  set(line: RoomLine, said: unknown) {
    const wanted = new Set(
      (Array.isArray(said) ? said.slice(0, MOST) : []).flatMap((r) => roomIn(r)?.room ?? []),
    )
    const was = rooms.get(line) ?? new Set<Room>()
    let moved = false
    for (const room of was)
      if (!wanted.has(room)) {
        const left = inside.get(room)
        left?.delete(line)
        if (!left?.size) inside.delete(room)
        moved = true
      }
    if (wanted.size) rooms.set(line, wanted)
    else rooms.delete(line)
    for (const room of wanted)
      if (!was.has(room)) {
        inside.set(room, (inside.get(room) ?? new Set()).add(line))
        moved = true
        first(line, room)
      }
    if (moved) says()
  },
  leave: (line: RoomLine) => roundRooms.set(line, []),

  /** From the program beside us. */
  hear(m: ToFront) {
    if (m.kind === 'price') {
      const { coin, at, usd } = m
      lines.add(coin, at, usd)
      off.set(coin, m.off)
      tell(`price:${coin}`, { ...{ type: 'price', coin, at, usd }, off: m.off })
      return
    }
    // `node --watch` says things of its own over the same wire.
    if (m.kind !== 'heard') return
    const table = tableOf(m.network)
    if (m.first) table.clear()
    for (const h of m.list) {
      const who = h.type === 'paid' ? table.rounds.get(roundName(h.round))?.all.get(h.who) : undefined
      for (const name of table.hear(h)) changed.add(`round:${m.network}:${name}`)
      if (!m.first) for (const f of hears) f(m.network, h, who)
    }
    // A round nobody has bet on isn't in the table, and its price is news all the same.
    if (m.list.some((h) => h.type === 'price'))
      for (const room of inside.keys()) if (room.startsWith(`round:${m.network}:`)) changed.add(room)
    if (soon) return
    soon = true
    setTimeout(() => {
      soon = false
      for (const room of changed) {
        const it = roomIn(room)
        if (it?.round && it.network && inside.has(room)) tell(room, roundNow(it.network, it.round))
      }
      changed.clear()
    }, PACE)
  },
  /** It has just started, and hears where people are. */
  starts(say: (m: FromFront) => void) {
    saying = say
    says()
  },
  /** Everything that's heard as it happens. `who`: whose money was sent. */
  each: (f: (network: NetworkId, h: Heard, who?: Bettor) => void) => void hears.add(f),

  now: (network: NetworkId, round: Round) => tableOf(network).now(round),
  /** Everybody in it, the largest first. */
  people: (network: NetworkId, round: Round): Bettor[] =>
    [...(tableOf(network).rounds.get(roundName(round))?.all.values() ?? [])].sort((a, b) =>
      b.up + b.down > a.up + a.down ? 1 : -1,
    ),
  /** How many are in a room, for the tests. */
  size: (network: NetworkId, round: Round) => inside.get(roundRoom(network, round))?.size ?? 0,
  coins: () => [...lines.points].map(([coin, all]) => ({ coin, usd: all.at(-1)?.usd, at: all.at(-1)?.at })),
}
