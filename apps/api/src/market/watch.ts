/** Keeps the collector running beside us. It's a program of its own, so whatever happens in it, payments never notice. */
import { type ChildProcess, fork } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { log } from '../log.ts'
import { roundRooms } from '../rounds/rooms.ts'
import type { ToFront } from '../rounds/run.ts'
import { tradeNews } from '../trades/news.ts'

/** Beside this file as it's written, and beside the one everything is packed into. */
const PROGRAM = import.meta.url.endsWith('.ts') ? 'main.ts' : 'market.js'
const [FIRST, MOST] = [1_000, 60_000]
/** It ran this long, so what stopped it isn't something it does at every start. */
const WELL = 10 * 60_000
/** It said itself that it can't work here. */
const NEVER = 3

export function watchMarket() {
  if (process.env.MARKET_OFF) return () => undefined
  let child: ChildProcess | undefined
  let [ended, wait] = [false, FIRST]
  const start = () => {
    if (ended) return
    const since = Date.now()
    child = fork(fileURLToPath(new URL(`./${PROGRAM}`, import.meta.url)), {
      // Not ours: `--watch` would start it a second time, and it needs far less room.
      execArgv: ['--max-old-space-size=160'],
    })
    const mine = child
    // Payments are carried in this program, so nothing said over there may ever stop it.
    mine.on('message', (m) => {
      try {
        roundRooms.hear(m as ToFront)
        tradeNews.hear(m as { kind?: unknown })
      } catch (e) {
        log('rounds-misheard', { why: String((e as Error)?.message ?? e).slice(0, 200) })
      }
    })
    roundRooms.starts((m) => void (mine.connected && mine.send(m)))
    child.once('exit', (code, signal) => {
      if (ended || code === NEVER) return
      wait = Date.now() - since > WELL ? FIRST : Math.min(wait * 2, MOST)
      log('market-again', { code, signal, wait })
      setTimeout(start, wait).unref()
    })
  }
  start()
  return () => {
    ended = true
    child?.kill()
  }
}
