/**
 * Counts who holds what, from all of Stellar's own files. About five gigabytes come in and nothing of them is kept, so
 * it's a program of its own that's started once a week, does this one thing and ends. It tells the collector, because
 * only the collector writes.
 */
import { Asset } from '@stellar/stellar-sdk'
import { NETWORKS } from '@stillmine/core/config'
import { buckets, type Counted, counting, entries } from './state.ts'
import { THINGS } from './things.ts'

/** More than the page shows: whoever moves up during the week is found among them. */
const MOST = 100
const TRIES = 5

export interface Told {
  id: string
  held: Counted
}

const wanted = [...new Set(THINGS.flatMap((t) => t.on ?? []))].map((id) => {
  const [code, issuer] = id.split(':')
  const asset = id === 'native' ? Asset.native() : new Asset(code as string, issuer)
  return { id, asset, contract: asset.contractId(NETWORKS.mainnet.passphrase) }
})

const count = counting(wanted, MOST)
for (const file of await buckets()) {
  for (let again = 1; ; again++) {
    try {
      // Read twice is the same as read once: whoever was met already is passed over.
      for await (const entry of entries(file)) count.take(entry)
      break
    } catch (e) {
      if (again === TRIES) throw e
      await new Promise((go) => setTimeout(go, again * 10_000))
    }
  }
}
for (const [id, held] of count.done()) process.send?.({ id, held } satisfies Told)
process.disconnect?.()
