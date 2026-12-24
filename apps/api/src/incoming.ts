/** Money arriving, seen in the block itself. Stellar announces every transfer, whoever made it. */

import { Address, scValToNative, xdr } from '@stellar/stellar-sdk'
import { asset, type Stellar } from '@stillmine/core/chain'
import type { NetworkId } from '@stillmine/core/config'
import { live } from './live.ts'

/** Stellar takes five filters of five patterns in one question. */
const PATTERNS = 5
const FILTERS = 5
const ANY = '*'

const chunks = <T>(list: T[], size: number) =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size))

export async function incoming(stellar: Stellar, network: NetworkId, from: number, to: number) {
  const transfer = xdr.ScVal.scvSymbol('transfer').toXdr('base64')
  const patterns = live
    .watched(network)
    .map((a) => [transfer, ANY, new Address(a).toScVal().toXdr('base64'), ANY])
  const questions = chunks(chunks(patterns, PATTERNS), FILTERS).map((group) =>
    stellar.ask((s) =>
      s.getEvents({
        startLedger: from,
        endLedger: to + 1,
        filters: group.map((topics) => ({ type: 'contract' as const, topics })),
        limit: 200,
      }),
    ),
  )
  for (const { events } of await Promise.all(questions))
    for (const e of events) {
      const [, sender, receiver, coin] = e.topic.map((t) => String(scValToNative(t)))
      if (!sender || !receiver || !coin || sender === receiver) continue
      const value = scValToNative(e.value) as bigint | { amount: bigint }
      // Anyone can write a contract that announces a transfer of "USDC". Only the coin's own contract counts.
      if (String(e.contractId) !== contractOf(coin, stellar.network.passphrase)) continue
      live.tell({
        type: 'received',
        network,
        owner: receiver,
        coin,
        units: String(typeof value === 'bigint' ? value : value.amount),
        from: sender,
        hash: e.txHash,
        block: e.ledger,
      })
    }
}

function contractOf(coin: string, passphrase: string): string | undefined {
  try {
    return asset(coin).contractId(passphrase)
  } catch {
    return undefined
  }
}
