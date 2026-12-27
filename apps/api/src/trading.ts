/**
 * What the exchange trades right now, on both networks. Asked once an hour for everybody and kept on disk, so nobody's
 * coin list waits for it, and a silent exchange leaves the last good answer standing.
 */
import { DatabaseSync } from 'node:sqlite'
import { NETWORKS, type NetworkId } from '@stillmine/core/config'
import { readTraded, type Traded } from '@stillmine/core/read/trading'
import { log } from './log.ts'
import { FILE } from './settings.ts'

const HOUR = 3_600_000
const db = new DatabaseSync(FILE)
db.exec(`
  pragma busy_timeout = 5000;
  create table if not exists traded (network text primary key, at integer not null, said text not null);
`)
const kept = new Map<string, { at: number; said: Traded[] }>(
  db
    .prepare('select network, at, said from traded')
    .all()
    .map((r) => [String(r.network), { at: Number(r.at), said: JSON.parse(String(r.said)) }]),
)
const save = db.prepare('insert or replace into traded (network, at, said) values (?, ?, ?)')

/** Nothing: we haven't had one answer yet, which isn't the same as nothing being traded. */
export const traded = (network: NetworkId) => kept.get(network)?.said

export function keepTraded() {
  for (const network of Object.keys(NETWORKS) as NetworkId[]) {
    const turn = async () => {
      const left = (kept.get(network)?.at ?? 0) + HOUR - Date.now()
      if (left > 0) return void setTimeout(turn, left).unref()
      let wait = HOUR
      try {
        const said = await readTraded(network)
        if (!said.length) throw new Error('Nothing is traded')
        const at = Date.now()
        kept.set(network, { at, said })
        save.run(network, at, JSON.stringify(said))
        log('traded', { network, count: said.length })
      } catch (e) {
        wait = 60_000
        log('not-traded', { network, why: String(e) })
      }
      setTimeout(turn, wait).unref()
    }
    void turn()
  }
}
