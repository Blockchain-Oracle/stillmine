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
