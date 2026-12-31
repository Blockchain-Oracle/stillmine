import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  type FeeBumpTransaction,
  Keypair,
  type rpc,
  SorobanDataBuilder,
  type xdr,
} from '@stellar/stellar-sdk'
import { guardAddress, hex, type Stellar } from '@stillmine/core/chain'
import { address, choice } from '@stillmine/core/chain/value'
import { NETWORKS } from '@stillmine/core/config'
import type { Settings } from './settings.ts'

process.env.DATA = ':memory:'
const { limits } = await import('./settings.ts')
const { spent } = await import('./store.ts')
const { Blocks } = await import('./carry/blocks.ts')
const { Ours } = await import('./carry/ours.ts')
const { Pool } = await import('./carry/pool.ts')
const { Wallets } = await import('./wallets.ts')

const XLM = 10_000_000n
const net = NETWORKS.testnet
const turn = () => new Promise<void>((done) => setImmediate(done))

async function world(p: { opened?: boolean; bound?: string; fails?: boolean } = {}) {
  const owner = Keypair.random().publicKey()
  const first = hex(Keypair.random().rawPublicKey())
  const guard = guardAddress(net.factory, first, 0, net.passphrase)
  const visitor = [first]
  const sent: FeeBumpTransaction[] = []
  let reads = 0
  let ledger = 1000
  const server = {
    getLedgerEntries: async (...asked: xdr.LedgerKey[]) => {
      reads++
      return {
        latestLedger: ledger,
        entries:
          asked[0]?.type === 'account'
            ? asked.map((k) => ({
                val: {
                  type: 'account',
                  value: {
                    accountId: k.type === 'account' && k.value.accountId,
                    seqNum: 10n,
                  },
                },
              }))
            : p.bound
              ? [
                  {
                    val: {
                      type: 'contractData',
                      value: {
                        val: {
                          type: 'scvContractInstance',
                          value: {
                            executable: { type: 'contractExecutableStellarAsset' },
                            storage: [{ key: choice('Owner'), val: address(p.bound) }],
                          },
                        },
                      },
                    },
                  },
                ]
              : [],
      }
    },
    getAccountEntry: async (who: string) => {
      reads++
      if (who === owner && !p.opened) throw Object.assign(new Error('not found'), { code: 404 })
      return { seqNum: 10n }
    },
    getLatestLedger: async () => ({ sequence: ledger++ }),
    simulateTransaction: async () => ({ minResourceFee: '1000', transactionData: new SorobanDataBuilder() }),
    sendTransaction: async (t: FeeBumpTransaction) => {
      sent.push(t)
      return { status: p.fails ? 'ERROR' : 'PENDING', hash: hex(t.hash()) }
    },
    getTransaction: async () => ({
      status: 'SUCCESS',
      latestLedger: ledger,
      ledger,
      resultXdr: { feeCharged: 100n },
      resultMetaXdr: { type: 'v3', value: { operations: [] } },
    }),
  } as unknown as rpc.Server
  const stellar: Stellar = { network: net, ask: (q) => q(server) }
  const main = Keypair.random()
  const pool = new Pool(stellar, main.secret(), 3)
  await pool.ready(new Set())
  const settings: Settings = {
    ...limits.testnet,
    network: 'testnet',
    secret: main.secret(),
    gift: 6n * XLM,
    deposit: 3n * XLM,
    gifts: spent.ever('testnet', 'gift') + 100n * XLM,
    opens: { each: 2, all: 100 },
  }
  const ours = new Ours(stellar, pool, new Blocks(stellar), settings)
  const wallets = new Wallets(ours, settings)
  return { wallets, settings, owner, first, guard, visitor, sent, reads: () => reads }
}

test('an invalid address or key never reaches Stellar or spends the wallet budget', async (c) => {
  c.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 1_800_000_000_000 })
  const w = await world()
  const before = w.reads()
  for (const p of [
    { owner: 'wrong', first: w.first },
    { owner: w.owner, first: 'aa' },
  ])
    assert.deepEqual(await w.wallets.open({ ...p, visitor: w.visitor }), {
      ok: false,
      reason: { code: 'not-allowed', detail: undefined },
    })
  assert.equal(w.reads(), before)
  assert.deepEqual(w.sent, [])
})

test('a key already bound to another address cannot be used to get another gift', async (c) => {
  c.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 1_800_000_000_000 })
  const w = await world({ bound: Keypair.random().publicKey() })
  const before = spent.ever('testnet', 'gift')
  const answer = await w.wallets.open(w)
  assert.equal(!answer.ok && answer.reason.code, 'not-allowed')
  assert.equal(spent.ever('testnet', 'gift'), before)
  assert.deepEqual(w.sent, [])
})

test('asking twice at once opens one address and reserves one gift before it goes out', async (c) => {
  c.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 1_800_000_000_000 })
  const w = await world()
  const before = spent.ever('testnet', 'gift')
  assert.deepEqual(await Promise.all([w.wallets.open(w), w.wallets.open(w)]), [{ ok: true }, { ok: true }])
  assert.equal(spent.ever('testnet', 'gift') - before, 6n * XLM)
  await turn()
  const creates = w.sent
    .flatMap((t) => t.innerTransaction.operations)
    .filter((o) => o.type === 'createAccount')
  assert.equal(creates.length, 1)
  assert.equal(creates[0]?.destination, w.owner)
  assert.equal(creates[0]?.startingBalance, '6.0000000')
})

test('an address that already has money gets a guard without another gift', async (c) => {
  c.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 1_800_000_000_000 })
  const w = await world({ opened: true })
  const before = spent.ever('testnet', 'gift')
  assert.deepEqual(await w.wallets.open(w), { ok: true })
  await turn()
  assert.equal(spent.ever('testnet', 'gift'), before)
  assert.equal(w.sent.length, 1)
  assert.equal(w.sent[0]?.innerTransaction.operations[0]?.type, 'invokeHostFunction')
})

test('a gift one unit past the lifetime budget is refused before anything is sent', async (c) => {
  c.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 1_800_000_000_000 })
  const w = await world()
  w.settings.gifts = spent.ever('testnet', 'gift') + 6n * XLM - 1n
  const answer = await w.wallets.open(w)
  assert.equal(!answer.ok && answer.reason.detail, 'none-left')
  assert.deepEqual(w.sent, [])
})

test('a failed opening returns its reserved gift to the lifetime budget', async (c) => {
  c.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 1_800_000_000_000 })
  const w = await world({ fails: true })
  const before = spent.ever('testnet', 'gift')
  await w.wallets.open(w)
  await turn()
  assert.equal(w.sent.length, 6)
  assert.equal(spent.ever('testnet', 'gift'), before)
  assert.equal(spent.by('testnet', 'gift', w.guard, 0), 0n)
})

test('two requests to cover a deposit send only the missing XLM and respect its cap', async (c) => {
  c.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 1_800_000_000_000 })
  const w = await world()
  spent.add('testnet', 'gift', XLM, w.guard)
  await Promise.all([w.wallets.cover(w.owner, w.guard, 8), w.wallets.cover(w.owner, w.guard, 8)])
  const payments = w.sent.flatMap((t) => t.innerTransaction.operations).filter((o) => o.type === 'payment')
  assert.equal(payments.length, 1)
  assert.equal(payments[0]?.destination, w.owner)
  assert.equal(payments[0]?.amount, '2.0000000')
  assert.equal(spent.by('testnet', 'gift', w.guard, 0), 3n * XLM)
  await w.wallets.cover(w.owner, w.guard, 20)
  assert.equal(w.sent.length, 1)
})

test('a failed deposit is not counted as money held beside the wallet', async (c) => {
  c.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 1_800_000_000_000 })
  const w = await world({ fails: true })
  spent.add('testnet', 'gift', XLM, w.guard)
  await w.wallets.cover(w.owner, w.guard, 8)
  assert.equal(w.sent.length, 3)
  assert.equal(spent.by('testnet', 'gift', w.guard, 0), XLM)
})
