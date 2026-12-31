import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Keypair, type rpc, type xdr } from '@stellar/stellar-sdk'
import type { Stellar } from '@stillmine/core/chain'
import { NETWORKS } from '@stillmine/core/config'
import type { Settings } from './settings.ts'

process.env.DATA = ':memory:'
const { limits } = await import('./settings.ts')
const { Keeper } = await import('./keeper.ts')
const { Ours } = await import('./carry/ours.ts')
const { Pool } = await import('./carry/pool.ts')
const { Blocks } = await import('./carry/blocks.ts')
const { Wallets } = await import('./wallets.ts')
const { papers, spent, wallets } = await import('./store.ts')

function world(awake = false) {
  const main = Keypair.random()
  const server = {
    getLedgerEntries: async (...keys: xdr.LedgerKey[]) => ({
      latestLedger: 1000,
      entries: awake ? keys.map((key) => ({ key, liveUntilLedgerSeq: 10_000 })) : [],
    }),
    prepareTransaction: async () => assert.fail('No money may be spent'),
    sendTransaction: async () => assert.fail('No money may be spent'),
  } as unknown as rpc.Server
  const stellar: Stellar = { network: NETWORKS.testnet, ask: (q) => q(server) }
  const settings: Settings = {
    ...limits.testnet,
    network: 'testnet',
    secret: main.secret(),
    coins: { each: 0, all: 0 },
  }
  const ours = new Ours(stellar, new Pool(stellar, main.secret(), 2), new Blocks(stellar), settings)
  const keeper = new Keeper({ ours, wallets: new Wallets(ours, settings), settings })
  return keeper
}

test('a made-up coin cannot use the server’s gas to make a contract', async (c) => {
  const keeper = world()
  let checked = 0
  c.mock.method(globalThis, 'fetch', async () => {
    checked++
    return Response.json({ _embedded: { records: [] } })
  })
  const coin = `FAKE:${Keypair.random().publicKey()}`
  assert.deepEqual(await keeper.ready(coin, ['made-up coin']), {
    ok: false,
    reason: { code: 'not-accepted', detail: 'No such coin' },
  })
  assert.equal(checked, 1)
})

test('even a real coin cannot be made after the visitor’s coin budget is gone', async (c) => {
  const keeper = world()
  c.mock.method(globalThis, 'fetch', async () => Response.json({ _embedded: { records: [{}] } }))
  const coin = `REAL:${Keypair.random().publicKey()}`
  const answer = await keeper.ready(coin, ['no coin budget'])
  assert.equal(!answer.ok && answer.reason.code, 'limit')
})

test('a coin already awake does not use a visitor’s budget or need another transaction', async (c) => {
  const keeper = world(true)
  c.mock.method(globalThis, 'fetch', async () => assert.fail('The contract already exists'))
  const coin = `LIVE:${Keypair.random().publicKey()}`
  assert.deepEqual(await keeper.ready(coin, ['no coin budget']), { ok: true })
})

/** One approval that's due, of an account that agreed to it. Its bytes can't be read, so nobody gets as far as them. */
function due(renewals: Settings['renewals']) {
  const owner = Keypair.random().publicKey()
  const hash = Keypair.random().rawPublicKey()
  const server = {
    getLatestLedger: async () => ({ sequence: 1000 }),
    getAccountEntry: async () => ({
      ...{ seqNum: 1n, balance: 1n, numSubEntries: 1, ext: { type: 'v0' } },
      thresholds: { toBytes: () => [0, 1, 1, 1] },
      signers: [{ key: { type: 'signerKeyTypePreAuthTx', value: { toBytes: () => hash } }, weight: 1 }],
    }),
    sendTransaction: async () => assert.fail('No money may be spent'),
  } as unknown as rpc.Server
  const stellar: Stellar = { network: NETWORKS.testnet, ask: (q) => q(server) }
  const main = Keypair.random()
  const settings: Settings = { ...limits.testnet, network: 'testnet', secret: main.secret(), renewals }
  const ours = new Ours(stellar, new Pool(stellar, main.secret(), 2), new Blocks(stellar), settings)
  const keeper = new Keeper({ ours, wallets: new Wallets(ours, settings), settings })
  const paper = {
    ...{ network: 'testnet' as const, owner, hash: Buffer.from(hash).toString('hex'), number: '9' },
    ...{ kind: 'renewal' as const, starts: 900, until: 2000, envelope: 'cannot be read' },
  }
  papers.offer([paper])
  papers.settle('testnet', owner, { agreed: [paper.hash], at: 1n })
  const waits = (block: number) => papers.due('testnet', block).some((p) => p.owner === owner)
  const renew = () => (keeper as unknown as { renew(p: typeof paper): Promise<void> }).renew(paper)
  return { owner, renew, waits }
}
const LOTS = 50_000_000_000n

test('a renewal within every limit gets as far as its bytes, so the three below are stopped by a limit', async () => {
  const one = due({ all: LOTS, strangers: LOTS })
  assert.equal(one.waits(1000), true)
  await assert.rejects(one.renew())
})

test('past what renewals may cost us in a day, one is put off for an hour and nothing is spent', async () => {
  spent.add('testnet', 'renewal', 5_000)
  const one = due({ all: 5_000n, strangers: LOTS })
  await one.renew()
  assert.deepEqual([one.waits(1000), one.waits(1720)], [false, true])
})

test('wallets we didn’t make have a smaller day of their own', async () => {
  spent.add('testnet', 'renewal', 5_000, Keypair.random().publicKey())
  const one = due({ all: LOTS, strangers: 5_000n })
  await one.renew()
  assert.deepEqual([one.waits(1000), one.waits(1720)], [false, true])
})

test('one address can’t make us pay for renewals again and again in one week', async () => {
  const one = due({ all: LOTS, strangers: LOTS })
  for (let i = 0; i < limits.testnet.renews; i++) wallets.opened('testnet', `renew ${one.owner}`)
  await one.renew()
  assert.deepEqual([one.waits(1000), one.waits(1720)], [false, true])
})
