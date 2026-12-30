/**
 * What the coins of our rounds cost right now, from the biggest open order book, at most four times a second. A round is
 * decided by Reflector, which looks at more places, so the two are never quite the same. `off` is how far apart they
 * were over the last five minutes, and whoever draws the line moves it by that much.
 */

import { ROUND, type RoundCoin } from '@stillmine/core/config'
import type { Point } from '@stillmine/core/rounds/check'
import { averageOf, KEEPS } from '@stillmine/core/rounds/live'
import { WebSocket } from 'ws'
import { log } from '../log.ts'

const PLACE = 'wss://api.hyperliquid.xyz/ws'
/** Milliseconds. */
const [PACE, BEAT, SILENT] = [250, 20_000, 15_000]
const COINS = Object.keys(ROUND.coins) as RoundCoin[]

export interface Priced {
  coin: RoundCoin
  at: number
  usd: number
  off: number
}

/** One line for each coin, kept as long as a page shows it. */
export class Lines {
  readonly points = new Map<RoundCoin, Point[]>(COINS.map((c) => [c, []]))
  readonly off = new Map<RoundCoin, number>()

  add(coin: RoundCoin, at: number, usd: number) {
    const line = this.points.get(coin)
    if (!line || at < (line.at(-1)?.at ?? 0)) return
    // One a second is as fine as anybody can see. The newest one always counts.
    if (line.length > 1 && at - (line.at(-2) as Point).at < 1) line.pop()
    line.push({ at, usd })
    const from = at - KEEPS - ROUND.step
    const old = line.findIndex((p) => p.at >= from)
    if (old > 30) line.splice(0, old)
  }
  /** Reflector has said what the five minutes before `at` were worth. */
  meets(coin: RoundCoin, at: number, usd: number) {
    const ours = averageOf(this.points.get(coin) ?? [], at - ROUND.step, at)
    if (ours !== undefined && Math.abs(usd / ours - 1) < 0.01) this.off.set(coin, usd - ours)
  }
}

/** Keeps the line open for good. `tell` hears each new price. */
export function book(lines: Lines, tell: (p: Priced) => void) {
  let line: WebSocket | undefined
  let heard = 0
  let pause = 1_000
  let ended = false
  const fresh = new Map<RoundCoin, { at: number; usd: number }>()
  const start = () => {
    if (ended) return
    const mine = new WebSocket(PLACE)
    line = mine
    heard = Date.now()
    mine.on('open', () => {
      for (const coin of COINS)
        mine.send(JSON.stringify({ method: 'subscribe', subscription: { type: 'bbo', coin } }))
    })
    mine.on('message', (text) => {
      heard = Date.now()
      try {
        const m = JSON.parse(String(text)) as {
          channel?: string
          data?: { coin: string; time: number; bbo: ({ px: string } | null)[] }
        }
        if (m.channel !== 'bbo' || !m.data) return
        const [bid, ask] = m.data.bbo.map((x) => Number(x?.px))
        const [coin, usd] = [m.data.coin as RoundCoin, ((bid ?? 0) + (ask ?? 0)) / 2]
        if (!COINS.includes(coin) || !((bid ?? 0) > 0) || !((ask ?? 0) > 0)) return
        pause = 1_000
        fresh.set(coin, { at: m.data.time / 1_000, usd })
      } catch {
        // Not a price.
      }
    })
    mine.on('error', () => undefined)
    mine.on('close', () => {
      if (line !== mine || ended) return
      log('book-again', { wait: pause })
      setTimeout(start, pause)
      pause = Math.min(pause * 2, 30_000)
    })
  }
  start()
  const pace = setInterval(() => {
    for (const [coin, { at, usd }] of fresh) {
      lines.add(coin, at, usd)
      tell({ coin, at, usd, off: lines.off.get(coin) ?? 0 })
    }
    fresh.clear()
    if (Date.now() - heard > SILENT) line?.terminate()
  }, PACE)
  const beat = setInterval(() => {
    if (line?.readyState === WebSocket.OPEN) line.send('{"method":"ping"}')
  }, BEAT)
  return () => {
    ended = true
    clearInterval(pace)
    clearInterval(beat)
    line?.close()
  }
}
