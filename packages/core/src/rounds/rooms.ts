/** The rooms a page is in, and what was said there last. Two parts of a page can be in the same one. */
import type { NetworkId, RoundCoin } from '../config/index.ts'
import type { Point, Round } from './check.ts'
import { KEEPS, priceRoom, type Room, type RoomMessage, type RoundNow, roomsFor, roundRoom } from './live.ts'

export interface PriceLine {
  /** What it costs, in order of time, already moved to where the public price was last. It grows in place. */
  points: readonly Point[]
  /** By how much. Prices of the same market from somewhere else are moved by it too. */
  off: number
  /** When our server last said anything about it, on this device's clock. */
  heard: number
}

export function roomsWith(say: (rooms: Room[]) => void) {
  const inside = new Map<Room, Set<() => void>>()
  const lines = new Map<RoundCoin, { points: Point[]; off: number; heard: number }>()
  const rounds = new Map<Room, RoundNow>()
  let ahead: number | undefined
  let due = false
  /** Once, after everything that came and went in this moment: a page with thirty slips on it changes thirty rooms. */
  const says = () => {
    if (due) return
    due = true
    queueMicrotask(() => {
      due = false
      // Whoever comes back later gets all of it again. Until then it would only be old. And when one part of a page left
      // while another came, our server never heard of it and wouldn't say it a second time.
      for (const room of rounds.keys()) if (!inside.has(room)) rounds.delete(room)
      for (const coin of lines.keys()) if (!inside.has(priceRoom(coin))) lines.delete(coin)
      say(roomsFor([...inside.keys()]))
    })
  }
  const rings = (room: Room) => {
    for (const f of inside.get(room) ?? []) f()
  }
  /** The answer that travelled least says our server's clock best. */
  const clock = (now: number, first?: boolean) => {
    const by = now - Date.now()
    ahead = first || ahead === undefined ? by : Math.max(ahead, by)
  }
  return {
    /** In as long as it isn't left. `changed`: something was said there. */
    enter(room: Room, changed: () => void): () => void {
      const there = inside.get(room) ?? new Set()
      inside.set(room, there.add(changed))
      if (there.size === 1) says()
      return () => {
        there.delete(changed)
        if (there.size || inside.get(room) !== there) return
        inside.delete(room)
        says()
      }
    },
    hear(m: RoomMessage) {
      if (m.type === 'round') {
        clock(m.now)
        const room = `round:${m.network}:${m.round.name}` as const
        if (!inside.has(room)) return
        rounds.set(room, m.round)
        return rings(room)
      }
      const room = priceRoom(m.coin)
      if (!inside.has(room)) return
      if (m.type === 'line') {
        clock(m.now, true)
        const points = m.points.map(([at, usd]) => ({ at, usd: usd + m.off }))
        lines.set(m.coin, { points, off: m.off, heard: Date.now() })
        return rings(room)
      }
      const { points, off } = lines.get(m.coin) ?? { points: [] as Point[], off: m.off }
      const last = points.at(-1)
      if (last && m.at <= last.at) return
      // The public price landed: all of the line stands where that one says.
      if (off !== m.off) for (const p of points) p.usd += m.off - off
      points.push({ at: m.at, usd: m.usd + m.off })
      while ((points[1]?.at ?? m.at) < m.at - KEEPS) points.shift()
      lines.set(m.coin, { points, off: m.off, heard: Date.now() })
      rings(room)
    },
    price: (coin: RoundCoin): PriceLine | undefined => lines.get(coin),
    round: (network: NetworkId, r: Round) => rounds.get(roundRoom(network, r)),
    /** Now, in seconds, on our server's clock: a device's own can be minutes wrong, and a round closes on the second. */
    now: () => (Date.now() + (ahead ?? 0)) / 1_000,
  }
}
export type Rooms = ReturnType<typeof roomsWith>
