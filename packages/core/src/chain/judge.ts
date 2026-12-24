/** Stellar's own answer to "did it happen?", asked without our server. */
import type { rpc } from '@stellar/stellar-sdk'
import { BLOCKS } from '../config/index.ts'
import type { Event, Proof } from '../flow/action.ts'
import { type ActionNumber, numberValue } from './guard.ts'
import { ledgerKey, nonceKey, type Stellar } from './stellar.ts'
import { choice, fromHex, read, symbol } from './value.ts'

const numberFrom = (p: Proof & { by: 'mark' }): ActionNumber => ({ made: p.made, random: fromHex(p.random) })

/** One answer holds both the block and the missing mark, so nothing can slip in between. */
export async function judge(stellar: Stellar, proof: Proof, until: number, quick = false): Promise<Event> {
  if (proof.by === 'approval') {
    const { entries, latestLedger } = await stellar.ask((s) =>
      s.getLedgerEntries(nonceKey(proof.who, BigInt(proof.nonce))),
    )
    if (entries[0]) return { type: 'happened', block: entries[0].lastModifiedLedgerSeq ?? latestLedger }
    if (latestLedger > until + BLOCKS.nonceKept) throw new Error('Too long ago for Stellar to remember')
    return { type: 'not-seen', over: latestLedger > until }
  }
  const number = numberFrom(proof)
  const { entries, latestLedger } = await stellar.ask((s) =>
    s.getLedgerEntries(ledgerKey(proof.guard, choice('Done', numberValue(number)), 'temporary')),
  )
  const found = entries[0]
  if (found?.val.type === 'contractData') {
    const { block } = read<{ block: number }>(found.val.value.val)
    // The record's link is a nicety. The payment is certain without it.
    if (quick) return { type: 'happened', block }
    const event = await findDone(stellar, proof.guard, number, block, block + 1).catch(() => undefined)
    return { type: 'happened', block, hash: event?.txHash }
  }
  // The guard forgets after a day. The public record doesn't, for a week.
  if (latestLedger > proof.made + BLOCKS.number) {
    const event = await findDone(stellar, proof.guard, number, proof.made, proof.made + BLOCKS.number + 1)
    if (event) return { type: 'happened', block: event.ledger, hash: event.txHash }
  }
  return { type: 'not-seen', over: latestLedger > until }
}

/** The guard announces every number it carries out. */
async function findDone(
  stellar: Stellar,
  guard: string,
  number: ActionNumber,
  from: number,
  to: number,
): Promise<rpc.Api.EventResponse | undefined> {
  const topics = [[symbol('done').toXdr('base64'), numberValue(number).toXdr('base64')]]
  const { events } = await stellar.ask((s) =>
    s.getEvents({
      startLedger: from,
      endLedger: to,
      filters: [{ type: 'contract', contractIds: [guard], topics }],
      limit: 1,
    }),
  )
  return events[0]
}
