/** Money arriving, seen in the block itself. Stellar announces every transfer, whoever made it. */

import type { rpc } from '@stellar/stellar-sdk'
import type { Stellar } from '@stillmine/core/chain'
import type { NetworkId } from '@stillmine/core/config'
import { cameTo, heard } from '@stillmine/core/read/came'
import { live } from './live.ts'

/** Stellar takes five filters of five patterns in one question. */
const PATTERNS = 5
const FILTERS = 5
/**
 * With more people than this looking, the whole block is read once and sorted here. A mainnet block has 300 to 540
 * transfers, 320 kB, in a third of a second. So however many look, it never costs more questions.
 */
const FEW = 50
const PAGE = 5_000
const PAGES = 3
/** After a pause, about the last ten minutes. Home shows the rest. */
const BACK = 120

const chunks = <T>(list: T[], size: number) =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size))

/** Answers the last block that was read to its end. */
export async function incoming(
  stellar: Stellar,
  network: NetworkId,
  first: number,
  to: number,
  /** Phones whose app is closed. */
  others: ReadonlySet<string>,
): Promise<number> {
  const from = Math.max(first, to - BACK)
  const watched = new Set([...live.watched(network), ...others])
  const patterns = watched.size > FEW ? cameTo() : [...watched].flatMap((a) => cameTo(a))
  const ask = async (group: string[][][]) => {
    const filters = group.map((topics) => ({ type: 'contract' as const, topics }))
    const all: rpc.Api.EventResponse[] = []
    let read = to
    let cursor: string | undefined
    for (let page = 0; page < PAGES; page++) {
      const r = await stellar.ask((s) =>
        s.getEvents(
          cursor
            ? { filters, cursor, limit: PAGE }
            : { filters, startLedger: from, endLedger: to + 1, limit: PAGE },
        ),
      )
      all.push(...r.events)
      const last = r.events.at(-1)?.ledger ?? to
      if (r.events.length < PAGE || last > to) break
      cursor = r.cursor
      // More than we read in one go. The block it stopped in may have more, so it comes again with the next ones.
      if (page === PAGES - 1) read = Math.max(from, last - 1)
    }
    return { all, read }
  }
  const groups = chunks(chunks(patterns, PATTERNS), FILTERS)
  const answers = await Promise.all(groups.map(ask))
  const read = Math.min(to, ...answers.map((a) => a.read))
  for (const { all } of answers)
    for (const e of all) {
      const c = heard(e, stellar.network.passphrase)
      if (!c || c.deposit || !watched.has(c.to) || c.block > read) continue
      live.tell({
        type: 'received',
        network,
        ...{ owner: c.to, coin: c.coin, units: String(c.units), from: c.from, hash: c.hash, block: c.block },
      })
    }
  return read
}
