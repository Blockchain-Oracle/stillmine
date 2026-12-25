/**
 * Writes down every permission anyone gives on Stellar, as it happens. Nobody can list the permissions an address has
 * given: it takes knowing who they went to. Stellar's own log tells, but forgets after a week, and a permission can
 * live for half a year. A wallet asks for this before it switches an old key off.
 */
import { scValToNative } from '@stellar/stellar-sdk'
import { givenFilter, inEvent, type Known } from '@stillmine/core/bring'
import { asset, connect } from '@stillmine/core/chain'
import { BRING, type Network, type NetworkId } from '@stillmine/core/config'
import { log } from './log.ts'
import { jobs, permissions } from './store.ts'

const PACE = 30_000
const ROWS = 1_000
/** The oldest block a server still promises may be gone by the time we ask for it. */
const MARGIN = 50
/** Which item, in Stellar's own bytes. A real one is a number. */
const LONGEST = 100
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
const blockOf = (cursor: string) => Number(BigInt(cursor.split('-')[0] ?? 0) >> 32n)

/** A coin on Stellar's own system says its name in every event, and only its own contract can have that name's address. */
function isOf(contract: string, name: unknown, passphrase: string) {
  try {
    return typeof name === 'string' && asset(name).contractId(passphrase) === contract
  } catch {
    return false
  }
}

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
          if (!g?.from.startsWith('G') || (g.item?.length ?? 0) > LONGEST) return []
          const name = e.topic[3]
          const sure = !!name && isOf(String(e.contractId), scValToNative(name), network.passphrase)
          return [{ ...g, sure, block: e.ledger }]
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

/** Everyone this address has let take its coins, as far as we've written it down. Whether it still works isn't ours to say. */
export const letIn = (network: NetworkId, address: string): Known => ({
  given: permissions.of(network, address),
  guards: jobs.guards(network, address),
  since: permissions.read(network)?.first,
})
