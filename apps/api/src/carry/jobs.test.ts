import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Address, Keypair, type rpc, SorobanDataBuilder, type xdr } from '@stellar/stellar-sdk'
import {
  approval,
  coinContract,
  guardAddress,
  guardCalls,
  hex,
  hostFunction,
  newNumber,
  payment,
  type Stellar,
  withQuantumKey,
} from '@stillmine/core/chain'
import { address, bytes, choice, fromHex, list } from '@stillmine/core/chain/value'
import { GUARD_CODES, NETWORKS } from '@stillmine/core/config'
import type { Job } from '@stillmine/core/flow'
import { nameOf } from '@stillmine/core/keys/derive'
import { sealingKey, signingKey } from '@stillmine/core/keys/sign'
import type { Settings } from '../settings.ts'

process.env.DATA = ':memory:'
const { limits } = await import('../settings.ts')
const { jobs, spent } = await import('../store.ts')
const { Wallets } = await import('../wallets.ts')
const { Blocks } = await import('./blocks.ts')
const { Jobs } = await import('./jobs.ts')
const { Ours } = await import('./ours.ts')
const { Pool } = await import('./pool.ts')

const net = NETWORKS.testnet
const owner = Keypair.fromRawEd25519Seed(new Uint8Array(32).fill(1)).publicKey()
const to = Keypair.fromRawEd25519Seed(new Uint8Array(32).fill(2)).publicKey()
const secret = new Uint8Array(32).fill(3)
const keys = { signing: signingKey(secret), sealing: sealingKey(secret) }
const guard = guardAddress(net.factory, nameOf(keys), 0, net.passphrase)
const coin = coinContract('native', net.passphrase)
const code = GUARD_CODES[0] ?? assert.fail('No guard code')
const settings: Settings = { ...limits.testnet, network: 'testnet', secret: '', carriers: 2 }

function approved(until = 1024): Job {
  const number = newNumber(1000)
  const tree = guardCalls(guard).run(number, [], [payment({ coin, guard, owner, to, amount: 12_3456789n })])
  return {
    id: hex(number.random),
    network: 'testnet',
    call: hostFunction(tree).toXdr('base64'),
    approvals: [withQuantumKey(approval(guard, tree, until), keys, net.passphrase).toXdr('base64')],
    proof: { by: 'approval', who: '', nonce: '', until },
  }
}

async function world(j: Job, decide: () => 'SUCCESS' | 'FAILED' | 'NOT_FOUND' = () => 'SUCCESS') {
  const sent: string[] = []
  let ledger = 1000
  let simulations = 0
  const server = {
    getLedgerEntries: async (...asked: xdr.LedgerKey[]) => ({
      latestLedger: ledger,
      entries:
        asked[0]?.type === 'account'
          ? asked.map((k) => ({
              val: {
                type: 'account',
                value: { accountId: k.type === 'account' && k.value.accountId, seqNum: 10n },
              },
            }))
          : [
              {
                val: {
                  type: 'contractData',
                  value: {
                    val: {
                      type: 'scvContractInstance',
                      value: {
                        executable:
                          asked[0]?.type === 'contractData' &&
                          Address.fromScAddress(asked[0].value.contract).toString() === guard
                            ? {
                                type: 'contractExecutableWasm',
                                value: { toBytes: () => fromHex(code) },
                              }
                            : { type: 'contractExecutableStellarAsset' },
                        storage: [
                          { key: choice('Owner'), val: address(owner) },
                          { key: choice('Keys'), val: list([bytes(fromHex(nameOf(keys)))]) },
                        ],
                      },
                    },
                  },
                },
              },
            ],
    }),
    getAccountEntry: async () => ({ seqNum: 10n }),
    getLatestLedger: async () => ({ sequence: ledger++, closeTime: 1_800_000_000 }),
    simulateTransaction: async () => {
      simulations++
      return { minResourceFee: '1000', transactionData: new SorobanDataBuilder().setResourceFee(1000n) }
    },
    sendTransaction: async (t: { toXdr(): string; hash(): Uint8Array }) => {
      const r = jobs.get('testnet', j.id)
      assert.equal(r?.state, 'sent')
      assert.equal(r.envelope, t.toXdr())
      sent.push(t.toXdr())
      return { status: 'PENDING', hash: hex(t.hash()) }
    },
    getTransaction: async () => ({
      status: decide(),
      latestLedger: ledger,
      latestLedgerCloseTime: '1800000000',
      ledger,
      resultXdr: { feeCharged: 4321n },
      resultMetaXdr: { type: 'v3', value: { operations: [] } },
    }),
  } as unknown as rpc.Server
  const stellar: Stellar = { network: net, ask: (q) => q(server) }
  const main = Keypair.fromRawEd25519Seed(new Uint8Array(32).fill(4))
  const pool = new Pool(stellar, main.secret(), 2)
  await pool.ready(new Set())
  const blocks = new Blocks(stellar)
  const ours = new Ours(stellar, pool, blocks, settings)
  const wallets = new Wallets(ours, settings)
  const runner = new Jobs({
    stellar,
    settings,
    pool,
    blocks,
    ours,
    guards: { of: wallets.guardOf, holds: wallets.holds, open: wallets.isOpen, coin: wallets.isCoin },
    tell: () => undefined,
  })
  return { runner, sent, simulations: () => simulations }
}

const turn = () => new Promise<void>((done) => setImmediate(done))

test('two requests for one approval save it before sending and carry it only once', async (c) => {
  c.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 1_800_000_000_000 })
  const j = approved()
  const { runner, sent } = await world(j)
  assert.deepEqual(await Promise.all([runner.take(j), runner.take(j)]), [
    { type: 'taken' },
    { type: 'taken' },
  ])
  await turn()
  assert.equal(sent.length, 1)
  assert.equal(jobs.get('testnet', j.id)?.state, 'happened')
  assert.equal((await runner.take(j)).type, 'happened')
  assert.equal(sent.length, 1)
})

test('an approval whose last block has passed costs no gas and leaves no job', async (c) => {
  c.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 1_800_000_000_000 })
  const j = approved(999)
  const { runner, sent, simulations } = await world(j)
  const answer = await runner.take(j)
  assert.equal(answer.type === 'refused' && answer.reason.code, 'too-old')
  assert.equal(jobs.get('testnet', j.id), undefined)
  assert.equal(simulations(), 0)
  assert.deepEqual(sent, [])
})

test('a failed contract keeps its approval and retries it before asking the person again', async (c) => {
  c.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 1_800_000_000_000 })
  const j = approved()
  let looks = 0
  const { runner, sent } = await world(j, () => (++looks === 1 ? 'FAILED' : 'SUCCESS'))
  const before = spent.by('testnet', 'pay', guard)
  await runner.take(j)
  for (let i = 0; i < 3; i++) {
    await turn()
    c.mock.timers.tick(450)
  }
  await turn()
  const r = jobs.get('testnet', j.id)
  assert.equal(r?.state, 'happened')
  assert.equal(r.fails, 1)
  assert.deepEqual(r.approvals, j.approvals)
  assert.equal(sent.length, 2)
  assert.equal(spent.by('testnet', 'pay', guard) - before, 8642n)
})

test('one approval cannot make the server pay for more than three failed transactions', async (c) => {
  c.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 1_800_000_000_000 })
  const j = approved()
  const { runner, sent } = await world(j, () => 'FAILED')
  await runner.take(j)
  for (let i = 0; i < 4; i++) {
    await turn()
    c.mock.timers.tick(450)
  }
  await turn()
  const r = jobs.get('testnet', j.id)
  assert.equal(r?.state, 'refused')
  assert.equal(r.fails, 3)
  assert.equal(r.public, true)
  assert.equal(sent.length, 3)
  assert.equal((await runner.take(j)).type, 'refused')
  assert.equal(sent.length, 3)
})

test('silence from Stellar leaves a public approval sent while it can still land', async (c) => {
  c.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 1_800_000_000_000 })
  const j = approved()
  let landed = false
  const { runner, sent } = await world(j, () => (landed ? 'SUCCESS' : 'NOT_FOUND'))
  await runner.take(j)
  await turn()
  const first = jobs.get('testnet', j.id)
  assert.equal(first?.state, 'sent')
  assert.equal(first.public, true)
  assert.equal((await runner.take(j)).type, 'sent')
  c.mock.timers.tick(10_000)
  await turn()
  assert.equal(jobs.get('testnet', j.id)?.state, 'sent')
  assert.equal(sent.length, 2)
  assert.equal(sent[1], sent[0])
  landed = true
  c.mock.timers.tick(450)
  await turn()
  assert.equal(jobs.get('testnet', j.id)?.state, 'happened')
})
