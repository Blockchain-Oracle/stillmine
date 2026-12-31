import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Keypair, type rpc, SorobanDataBuilder, type Transaction } from '@stellar/stellar-sdk'
import { heldKey, Refused, readCall, type Stellar } from '../chain/index.ts'
import { DEAREST, NETWORKS, USDC } from '../config/index.ts'
import { clean } from './clean.ts'
import type { Permission } from './look.ts'

const net = NETWORKS.testnet
const owner = Keypair.random()
const to = Keypair.random().publicKey()
const contract = 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC'
function world() {
  let sequence = 8n
  const server = {
    getAccountEntry: async () => ({
      seqNum: sequence,
      balance: 100_0000000n,
      thresholds: { toBytes: () => new Uint8Array([1, 1, 1, 1]) },
      signers: [],
      numSubEntries: 0,
      ext: { type: 'v0' },
    }),
    getLatestLedger: async () => ({ sequence: 1000 }),
    simulateTransaction: async () => ({ minResourceFee: '1000', transactionData: new SorobanDataBuilder() }),
  } as unknown as rpc.Server
  const stellar: Stellar = { network: net, ask: (q) => q(server) }
  return {
    stellar,
    server,
    advance: () => {
      sequence++
    },
  }
}

test('a failed batch of cancellations does not prevent the next offers being cancelled', async () => {
  const w = world()
  const offers = Array.from({ length: 101 }, (_, i) => ({
    id: String(i + 1),
    selling: 'native',
    buying: USDC.testnet,
    amount: '1.0000000',
  }))
  const sent: Transaction[] = []
  await clean(w.stellar, heldKey(owner), { offers, permissions: [], coins: [] }, {}, 'clean', async (t) => {
    sent.push(t)
    w.advance()
    if (sent.length === 1) throw new Refused('An offer was already gone')
  })
  assert.deepEqual(
    sent.map((t) => t.operations.length),
    [100, 1],
  )
  assert.deepEqual(
    sent.map((t) => t.sequence),
    ['9', '10'],
  )
  const last = sent[1]?.operations[0]
  assert.equal(last?.type, 'manageSellOffer')
  assert.equal(last.offerId, '101')
  assert.equal(last.amount, '0.0000000')
})

test('an unanswered cancellation never starts another batch while the first could still land', async () => {
  const w = world()
  let sent = 0
  const offers = Array.from({ length: 101 }, (_, i) => ({
    id: String(i + 1),
    selling: 'native',
    buying: USDC.testnet,
    amount: '1.0000000',
  }))
  await assert.rejects(
    clean(w.stellar, heldKey(owner), { offers, permissions: [], coins: [] }, {}, 'clean', async () => {
      sent++
      throw new Error('No answer')
    }),
    /No answer/,
  )
  assert.equal(sent, 1)
})

test('a stranger’s expensive permission is left alone while the next affordable one is revoked', async (c) => {
  const w = world()
  let tried = 0
  c.mock.method(w.server, 'simulateTransaction', async () => ({
    minResourceFee: String(++tried === 1 ? DEAREST + 1n : 1000n),
    transactionData: new SorobanDataBuilder(),
  }))
  const permissions: Permission[] = [
    { contract, to, of: 'coin', amount: 100_0000000n },
    { contract, to: owner.publicKey(), of: 'coin', amount: 200_0000000n },
    { contract, to, of: 'coin', stays: 'stranger' },
  ]
  const sent: Transaction[] = []
  await clean(w.stellar, heldKey(owner), { offers: [], permissions, coins: [] }, {}, 'clean', async (t) => {
    sent.push(t)
  })
  assert.equal(tried, 2)
  assert.equal(sent.length, 1)
  const op = sent[0]?.operations[0]
  assert.equal(op?.type, 'invokeHostFunction')
  const { scValToNative } = await import('@stellar/stellar-sdk')
  assert.deepEqual(readCall(op.func).args.map(scValToNative), [
    owner.publicKey(),
    owner.publicKey(),
    0n,
    2000,
  ])
})
