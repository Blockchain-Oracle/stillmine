/** Reads what contracts tell on Stellar, from a while back until now, and then whatever is new. */
import type { rpc } from '@stellar/stellar-sdk'
import type { Stellar } from '@stillmine/core/chain'

const PAGE = 1_000
/** Seconds a block takes on average, and a little less, so the beginning is never missed. */
const BLOCK = 4.8
export type Told = Pick<rpc.Api.EventResponse, 'topic' | 'value' | 'txHash' | 'ledgerClosedAt'> & {
  contractId?: unknown
}

/** The block a bookmark stands in. */
const blockOf = (cursor: string) => Number(BigInt(cursor.split('-')[0] ?? 0) >> 32n)

/**
 * `next()` answers what's new since the last time. The first time that's the last days, in as many questions as it takes,
 * and so it is again when its place is forgotten: `first` says that everything known before is told once more. `since`:
 * how many seconds back it starts.
 */
export function following<T>(
  stellar: Stellar,
  p: { filters: rpc.Api.EventFilter[]; since: number; means: (e: Told) => T[] },
) {
  let cursor: string | undefined
  let first = true
  /** Read, and not handed on yet: a question after it failed. */
  let held: T[] = []
  const beginning = async () => {
    const [{ sequence }, { oldestLedger }] = await Promise.all([
      stellar.ask((s) => s.getLatestLedger()),
      stellar.ask((s) => s.getHealth()),
    ])
    return Math.max(sequence - Math.ceil(p.since / BLOCK), oldestLedger + 100)
  }
  async function page() {
    const from = cursor ? { cursor } : { startLedger: await beginning() }
    try {
      return await stellar.ask((s) =>
        s.getEvents({ ...(from as { cursor: string }), filters: p.filters, limit: PAGE }),
      )
    } catch (e) {
      // A place it no longer remembers. The next time starts over.
      if (cursor && /start|range|cursor/i.test(String((e as Error)?.message ?? JSON.stringify(e)))) {
        cursor = undefined
        first = true
        held = []
      }
      throw e
    }
  }
  return {
    async next(): Promise<{ list: T[]; first: boolean }> {
      for (;;) {
        const r = await page()
        for (const e of r.events) held.push(...p.means(e))
        const stands = cursor === r.cursor
        cursor = r.cursor
        // It looks through a part of its blocks at a time, so a page with nothing on it isn't the end.
        if (r.events.length < PAGE && (stands || blockOf(cursor) >= r.latestLedger - 1)) {
          const said = { list: held, first }
          held = []
          first = false
          return said
        }
      }
    },
  }
}
