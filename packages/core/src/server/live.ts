/** The live line: our server says what happens to these addresses the moment it happens. Losing it loses nothing. */
import type { Coming } from '../across/coming.ts'
import { type NetworkId, TIME } from '../config/index.ts'
import type { Report } from '../flow/engine.ts'
import type { Room, RoomMessage } from '../rounds/live.ts'

export type LiveMessage =
  | RoomMessage
  | { type: 'action'; network: NetworkId; owner: string; id: string; report: Report }
  | { type: 'across'; network: NetworkId; owner: string; coming: Coming }
  | {
      type: 'received'
      network: NetworkId
      owner: string
      coin: string
      units: string
      from: string
      hash: string
      block: number
    }

export interface LiveLine {
  watch(list: { network: NetworkId; address: string }[]): void
  /** Where this page is. It hears what's said there for as long as it stays. */
  rooms(list: Room[]): void
  close(): void
}

/** A phone that slept can hold a dead line that still looks open. Silence this long means it's gone. */
const BEAT = 20_000
const FIRST_RETRY = 1_000

export function liveLine(
  base: string,
  on: { message: (m: LiveMessage) => void; open?: (open: boolean) => void },
): LiveLine {
  let watching: { network: NetworkId; address: string }[] = []
  let rooms: Room[] = []
  let line: WebSocket | undefined
  let closed = false
  let heard = 0
  let pause = FIRST_RETRY
  let retry: ReturnType<typeof setTimeout> | undefined

  const say = () => {
    if (line?.readyState === WebSocket.OPEN) line.send(JSON.stringify({ watch: watching, rooms }))
  }
  const start = () => {
    if (closed) return
    const mine = new WebSocket(`${base.replace(/^http/, 'ws')}/live`)
    line = mine
    mine.onopen = () => {
      heard = Date.now()
      pause = FIRST_RETRY
      say()
      on.open?.(true)
    }
    mine.onmessage = (e) => {
      heard = Date.now()
      const m = JSON.parse(String(e.data)) as LiveMessage | { type: 'here' }
      if (m.type !== 'here') on.message(m)
    }
    mine.onclose = () => {
      if (line !== mine) return
      on.open?.(false)
      // A little chance in the wait, so everyone doesn't come back in the same instant after a restart.
      retry = setTimeout(start, pause * (0.5 + Math.random()))
      pause = Math.min(pause * 2, TIME.refresh)
    }
  }
  const beat = setInterval(() => {
    if (line?.readyState !== WebSocket.OPEN) return
    if (Date.now() - heard > 2 * BEAT) line.close()
    else say()
  }, BEAT)
  start()

  return {
    watch(list) {
      watching = list
      say()
    },
    rooms(list) {
      rooms = list
      say()
    },
    close() {
      closed = true
      clearInterval(beat)
      clearTimeout(retry)
      line?.close()
    },
  }
}
