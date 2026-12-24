/**
 * Writes down every permission anyone gives on Stellar, as it happens. Nobody can list the permissions an address has
 * given: it takes knowing who they went to. Stellar's own log tells, but forgets after a week, and a permission can
 * live for half a year. A wallet asks for this before it switches an old key off.
 */
import { givenFilter, inEvent } from '@stillmine/core/bring'
import { connect } from '@stillmine/core/chain'
import { BRING, type Network } from '@stillmine/core/config'
import { log } from './log.ts'
import { permissions } from './store.ts'

const PACE = 30_000
const ROWS = 1_000
/** The oldest block a server still promises may be gone by the time we ask for it. */
const MARGIN = 50
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
const blockOf = (cursor: string) => Number(BigInt(cursor.split('-')[0] ?? 0) >> 32n)

export async function recordPermissions(network: Network) {
  const stellar = connect(network)
  const filters = givenFilter()
  for (;;) {
    try {
      const { oldestLedger, latestLedger } = await stellar.ask((s) => s.getHealth())
      const before = permissions.read(network.id)
      const oldest = Number(oldestLedger) + MARGIN
      // Away for more than a week leaves a hole, so what we can promise starts over.
      const whole = before && before.last + 1 >= oldest
      const first = whole ? before.first : oldest
      let from = whole ? before.last + 1 : oldest
      let cursor: string | undefined
      while (from <= Number(latestLedger)) {
        const page = await stellar.ask((s) =>
          s.getEvents(
            cursor ? { filters, cursor, limit: ROWS } : { filters, startLedger: from, limit: ROWS },
          ),
        )
        const given = page.events.flatMap((e) => {
          const g = inEvent(e)
          return g?.from.startsWith('G') ? [{ ...g, block: e.ledger }] : []
        })
        cursor = page.cursor
        // A full page can end in the middle of a block, so that block isn't finished yet.
        const last = Math.min(blockOf(cursor) - 1, page.latestLedger)
        permissions.save(network.id, given, { first, last: Math.max(last, from - 1) })
        if (last <= from && page.events.length < ROWS) break
        from = last + 1
      }
      permissions.forget(network.id, Number(latestLedger) - BRING.oldest)
    } catch (e) {
      log('permissions-stopped', {
        network: network.id,
        why: String((e as Error)?.message ?? e).slice(0, 200),
      })
    }
    await wait(PACE)
  }
}
