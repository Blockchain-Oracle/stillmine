import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nativeToScVal, type rpc } from '@stellar/stellar-sdk'
import { BLOCKS, NETWORKS } from '../config/index.ts'
import type { Proof } from '../flow/action.ts'
import { judge } from './judge.ts'
import type { Stellar } from './stellar.ts'

const guard = 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC'
const mark: Proof = { by: 'mark', guard, made: 100, random: 'ab'.repeat(16), until: 124 }
const nonce: Proof = { by: 'approval', who: guard, nonce: '-7', until: 124 }
function source(block: number, found?: number, event?: { ledger: number; txHash: string }, unread = false) {
  const asked: unknown[] = []
  const server = {
    getLedgerEntries: async () => ({
      latestLedger: block,
      entries:
        found === undefined
          ? []
          : [
              {
                lastModifiedLedgerSeq: found,
                val: {
                  type: 'contractData',
                  value: { val: nativeToScVal({ block: found }, { type: { block: ['symbol', 'u32'] } }) },
                },
              },
            ],
    }),
    getEvents: async (q: unknown) => {
      asked.push(q)
      if (unread) throw new Error('Offline')
      return { events: event ? [event] : [] }
    },
  } as unknown as rpc.Server
  const stellar: Stellar = { network: NETWORKS.testnet, ask: (q) => q(server) }
  return { stellar, asked }
}

test('a missing payment is still possible at its last block and ends only after that block', async () => {
  for (const proof of [mark, nonce]) {
    assert.deepEqual(await judge(source(124).stellar, proof, 124), { type: 'not-seen', over: false })
    assert.deepEqual(await judge(source(125).stellar, proof, 124), { type: 'not-seen', over: true })
  }
})

test('a used approval is paid even when its public transaction has not appeared yet', async () => {
  const s = source(130, 110)
  assert.deepEqual(await judge(s.stellar, nonce, 124), { type: 'happened', block: 110 })
  assert.equal(s.asked.length, 0)
})

test('a payment mark is enough to say arrived without waiting for its receipt', async () => {
  const s = source(130, 110)
  assert.deepEqual(await judge(s.stellar, mark, 124, 'quick'), { type: 'happened', block: 110 })
  assert.equal(s.asked.length, 0)
})

test('a receipt is looked for in the payment block and for the same number', async () => {
  const s = source(130, 110, { ledger: 110, txHash: 'receipt' })
  assert.deepEqual(await judge(s.stellar, mark, 124), { type: 'happened', block: 110, hash: 'receipt' })
  assert.equal(s.asked.length, 1)
  assert.deepEqual(
    Object.entries(s.asked[0] as object).filter(([key]) =>
      ['startLedger', 'endLedger', 'limit'].includes(key),
    ),
    [
      ['startLedger', 110],
      ['endLedger', 111],
      ['limit', 1],
    ],
  )
})

test('a forgotten mark is looked up in the public record before saying it never arrived', async () => {
  const s = source(101 + BLOCKS.number, undefined, { ledger: 110, txHash: 'old-payment' })
  assert.deepEqual(await judge(s.stellar, mark, 124), { type: 'happened', block: 110, hash: 'old-payment' })
  assert.deepEqual((s.asked[0] as { startLedger: number }).startLedger, 100)
})

test('an approval too old for Stellar to remember is never called unpaid on a missing record', async () => {
  await assert.rejects(judge(source(125 + BLOCKS.nonceKept).stellar, nonce, 124), /Too long ago/)
})

test('a missing public receipt cannot undo a mark that proves the money arrived', async () => {
  const s = source(130, 110, undefined, true)
  assert.equal((await judge(s.stellar, mark, 124)).type, 'happened')
})

test('a server which cannot be reached never becomes evidence that a payment failed', async () => {
  const stellar: Stellar = {
    network: NETWORKS.testnet,
    ask: async () => {
      throw new Error('Offline')
    },
  }
  await assert.rejects(judge(stellar, mark, 124), /Offline/)
})
