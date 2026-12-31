import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Account, Keypair, Operation, type rpc, TransactionBuilder } from '@stellar/stellar-sdk'
import { NETWORKS } from '../config/index.ts'
import { Refused, send } from './send.ts'
import type { Stellar } from './stellar.ts'

const net = NETWORKS.testnet
const key = Keypair.fromRawEd25519Seed(new Uint8Array(32).fill(1))
const turn = () => new Promise<void>((done) => setImmediate(done))
const transaction = () =>
  new TransactionBuilder(new Account(key.publicKey(), '8'), {
    fee: '100',
    networkPassphrase: net.passphrase,
  })
    .addOperation(Operation.setOptions({}))
    .setTimeout(120)
    .build()

test('a pending transaction is sent again as the same bytes and never reported failed while Stellar is silent', async (c) => {
  c.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1_800_000_000_000 })
  const t = transaction()
  const sent: string[] = []
  let landed = false
  const server = {
    sendTransaction: async (got: typeof t) => {
      sent.push(got.toXdr())
      return { status: 'DUPLICATE', hash: 'same' }
    },
    getTransaction: async () =>
      landed ? { status: 'SUCCESS', ledger: 44, resultXdr: { feeCharged: 123n } } : { status: 'NOT_FOUND' },
  } as unknown as rpc.Server
  const stellar: Stellar = { network: net, ask: (q) => q(server) }
  let finished = false
  const done = send(stellar, t).then((r) => {
    finished = true
    return r
  })
  for (let i = 0; i < 24; i++) {
    await turn()
    c.mock.timers.tick(500)
  }
  await turn()
  assert.equal(finished, false)
  assert.deepEqual(sent, [t.toXdr(), t.toXdr()])
  landed = true
  c.mock.timers.tick(500)
  await turn()
  assert.deepEqual(await done, { hash: 'same', block: 44, value: undefined, fee: 123n })
})

test('a ledger failure is reported as a refusal instead of a successful payment', async () => {
  const server = {
    sendTransaction: async () => ({ status: 'PENDING', hash: 'failed' }),
    getTransaction: async () => ({ status: 'FAILED', resultXdr: { toJson: () => 'op_underfunded' } }),
  } as unknown as rpc.Server
  const stellar: Stellar = { network: net, ask: (q) => q(server) }
  await assert.rejects(
    send(stellar, transaction()),
    (e) => e instanceof Refused && e.detail.includes('op_underfunded'),
  )
})
