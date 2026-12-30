/** Stellar's own answer to "did it happen?", asked without our server. */
import type { rpc } from '@stellar/stellar-sdk'
import { BLOCKS } from '../config/index.ts'
import type { Event, Proof } from '../flow/action.ts'
import { type ActionNumber, broughtBy, numberValue, spareOf } from './guard.ts'
import { ledgerKey, nonceKey, type Stellar } from './stellar.ts'
import { choice, fromHex, read, symbol } from './value.ts'

const numberFrom = (p: Proof & { by: 'mark' }): ActionNumber => ({ made: p.made, random: fromHex(p.random) })

/** One answer holds both the block and the missing mark, so nothing can slip in between. */
export async function judge(
  stellar: Stellar,
  proof: Proof,
  until: number,
  how?: 'quick' | 'brings',
): Promise<Event> {
  const brought = async (hash?: string) => (how === 'brings' && hash ? await broughtIn(stellar, hash) : {})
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
    if (how === 'quick') return { type: 'happened', block }
    const event = await findDone(stellar, proof.guard, number, block, block + 1).catch(() => undefined)
    return { type: 'happened', block, hash: event?.txHash, ...(await brought(event?.txHash)) }
  }
  // The guard forgets after a day. The public record doesn't, for a week.
  if (latestLedger > proof.made + BLOCKS.number) {
    const event = await findDone(stellar, proof.guard, number, proof.made, proof.made + BLOCKS.number + 1)
    if (event)
      return {
        ...{ type: 'happened', block: event.ledger, hash: event.txHash },
        ...(await brought(event.txHash)),
      }
  }
  return { type: 'not-seen', over: latestLedger > until }
}

/** What a swap brought, as the guard answered. Nothing if that can't be read: the history has it a moment later. */
const broughtIn = (stellar: Stellar, hash: string) =>
  stellar
    .ask((s) => s.getTransaction(hash))
    .then((t) =>
      t.status === 'SUCCESS' ? { got: broughtBy(t.returnValue), spare: spareOf(t.returnValue) } : {},
    )
    .catch(() => ({}))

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
