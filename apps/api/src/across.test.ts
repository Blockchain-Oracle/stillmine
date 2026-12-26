/** Dollars on their way here: what our server believes, what it doesn't, and that none of them ever counts twice. */
import assert from 'node:assert/strict'
import { after, beforeEach, test } from 'node:test'
import { meantFor } from '@stillmine/core/across/circle'
import type { Announced } from '@stillmine/core/across/coming'
import { bytesOf } from '@stillmine/core/address'
import { guardAddress } from '@stillmine/core/chain'
import { BRIDGE, NETWORKS } from '@stillmine/core/config'
import { CIRCLE, placeAt } from '@stillmine/core/config/others'
import type { Settings } from './settings.ts'
import type { Transfer } from './store.ts'

process.env.DATA = ':memory:'
const { close, transfers } = await import('./store.ts')
const { Across } = await import('./across.ts')
after(close)

const NET = 'testnet'
const OWNER = 'GCSSSSENYB5B25I3SFRXRNFCSF3QR4WIT6WOX5HFWY5LKDXFM5SG2LQS'
const OTHER = 'GCVCY5KIXQ5DEZPWDNM3TJB3E46XVRXIFW5PBG7BJBGAKSY6ON7IJWQM'
const BY = '0x40FA4BcD07e1FB3E9E112B04E4677390c97ac410'
const { factory = '', passphrase } = NETWORKS[NET]
const GUARD = guardAddress(factory, '1'.repeat(64), 0, passphrase)
const settings = { network: NET } as Settings
const wallets = { guardOf: async (g: string) => (g === GUARD ? { owner: OWNER } : undefined) }
const across = new Across({ ours: undefined as never, wallets: wallets as never, settings })
const step = (id: string) => across['step'](transfers.get(NET, id) as Transfer)

const n = (v: bigint | number | string) => BigInt(v).toString(16).padStart(64, '0')
const mine = Buffer.from(bytesOf(BRIDGE[NET].gives)).toString('hex')
/** What Arc writes down when dollars leave it for an address here. */
const leaves = (hash: string, to = OWNER, units = 2_000_000) => {
  const words = meantFor(to).slice(2)
  return {
    ...{ address: CIRCLE[NET].takes, transactionHash: hash, blockNumber: '0x64' },
    topics: [
      '0x0c8c1cbdc5190613ebd485511d4e2812cfa45eecb79d845893331fedad5130a5',
      `0x${n(placeAt(NET, 'arc').usdc)}`,
      `0x${n(BY)}`,
      `0x${n(2_000)}`,
    ],
    data: `0x${[n(units), mine, n(27), n(9), mine, n(0), n(7 * 32), n(words.length / 2)].join('')}${words.padEnd(128, '0')}`,
  }
}
const hash = (c: string) => `0x${c.repeat(64)}`

/** What a node on Arc says. */
let node: Record<string, () => unknown> = {}
beforeEach(() => {
  node = { eth_blockNumber: () => '0x80', eth_getLogs: () => [], eth_getTransactionReceipt: () => null }
})
globalThis.fetch = (async (_, p) => {
  const says = node[JSON.parse(String(p?.body)).method]
  if (!says) throw new TypeError('Nobody there')
  return new Response(JSON.stringify({ result: says() }))
}) as typeof fetch

const said = (id: string, more: Partial<Announced> = {}): Partial<Announced> => ({
  ...{ id: id.repeat(32), owner: OWNER, guard: GUARD, from: 'arc', by: BY, units: '2000000', quick: false },
  ...more,
})
const note = (p: Partial<Announced>) => across.note(p, ['1.2.3.4'])
const state = (id: string) => transfers.get(NET, id.repeat(32))?.state

test('only a wallet of ours is looked after, and only what can be looked for', async () => {
  const no: Partial<Announced>[] = [
    { id: 'short' },
    { owner: OTHER },
    { guard: 'CADQOBYHA4DQOBYHA4DQOBYHA4DQOBYHA4DQOBYHA4DQOBYHA4DQP5KR' },
    { by: OWNER },
    { from: 'solana' as never },
    { units: '999999' },
    { units: '-5' },
    { hash: '0x12' },
  ]
  for (const p of no) assert.equal((await note(said('a', p))).ok, false, JSON.stringify(p))
  // Their network says nothing, so it couldn't be found again. The page hears that before it asks anyone.
  node = {}
  assert.deepEqual(await note(said('a')), { ok: false, reason: { code: 'busy' } })
  assert.equal(state('a'), undefined)
})
test('said twice, it’s one, and the last time counts', async () => {
  assert.deepEqual(await note(said('b')), { ok: true })
  assert.deepEqual(await note(said('b', { units: '900000000' })), { ok: true })
  assert.equal(transfers.get(NET, 'b'.repeat(32))?.units, '900000000')
  // The same number for something else is somebody else's, or a mistake.
  assert.equal((await note(said('b', { from: 'base' }))).ok, false)
})
test('asked again days later, it’s looked for again from then on', async () => {
  await note(said('8'))
  const t = transfers.get(NET, '8'.repeat(32)) as Transfer
  const long = Date.now() - 49 * 3_600_000
  transfers.save({ ...t, made: long })
  await step('8'.repeat(32))
  assert.equal(state('8'), 'gone')
  await note(said('8'))
  await step('8'.repeat(32))
  assert.equal(state('8'), 'asked')
  // Their wallet sent it, and it isn't in a block for days: nobody says that it never left.
  across.left('8'.repeat(32), hash('6'))
  transfers.save({ ...(transfers.get(NET, '8'.repeat(32)) as Transfer), made: long })
  await step('8'.repeat(32))
  assert.equal(state('8'), 'asked')
})
test('it isn’t given up before every block was looked at', async () => {
  await note(said('7'))
  const t = transfers.get(NET, '7'.repeat(32)) as Transfer
  transfers.save({ ...t, made: Date.now() - 49 * 3_600_000 })
  node.eth_blockNumber = () => `0x${(12_000).toString(16)}`
  await step('7'.repeat(32))
  assert.equal(state('7'), 'asked')
  await step('7'.repeat(32))
  assert.equal(state('7'), 'gone')
})
test('a speck that somebody else sends is never carried at our cost', async () => {
  await note(said('6'))
  node.eth_getLogs = () => [leaves(hash('7'), OWNER, 1)]
  await step('6'.repeat(32))
  assert.equal(state('6'), 'asked')
})
test('Circle’s word for it is asked anew the way Circle wants it', async () => {
  const { again } = await import('@stillmine/core/across')
  const asked: [string, string | undefined][] = []
  const was = globalThis.fetch
  globalThis.fetch = (async (to, p) => {
    asked.push([String(to), p?.method])
    return new Response('{}')
  }) as typeof fetch
  assert.equal(await again(NET, '0x12'), true)
  globalThis.fetch = was
  assert.deepEqual(asked, [[`${CIRCLE[NET].says}/v2/reattest/0x12`, 'POST']])
})
test('what really left counts, and not what anyone said', async () => {
  await note(said('c'))
  await step('c'.repeat(32))
  assert.equal(state('c'), 'asked')
  node.eth_getLogs = () => [leaves(hash('1'), OTHER), leaves(hash('2'), OWNER, 5_000_000)]
  await step('c'.repeat(32))
  const t = transfers.get(NET, 'c'.repeat(32))
  assert.deepEqual([t?.state, t?.units, t?.hash], ['left', '5000000', hash('2')])
})
test('one leaving is never two arrivals', async () => {
  node.eth_getLogs = () => [leaves(hash('2'), OWNER, 5_000_000)]
  await note(said('d'))
  await step('d'.repeat(32))
  assert.equal(state('d'), 'asked')
})
test('somebody else’s record, named as one’s own, brings nothing', async () => {
  await note(said('e', { hash: hash('3') }))
  node.eth_getTransactionReceipt = () => ({ status: '0x1', logs: [leaves(hash('3'), OTHER)] })
  await step('e'.repeat(32))
  assert.equal(state('e'), 'asked')
})
test('one that did nothing there is over, and so is one nobody saw for two days', async () => {
  await note(said('f', { hash: hash('4') }))
  node.eth_getTransactionReceipt = () => ({ status: '0x0', logs: [] })
  await step('f'.repeat(32))
  assert.equal(state('f'), 'gone')
  await note(said('9'))
  const t = transfers.get(NET, '9'.repeat(32)) as Transfer
  transfers.save({ ...t, made: Date.now() - 49 * 3_600_000 })
  await step('9'.repeat(32))
  assert.equal(state('9'), 'gone')
  // Their wallet sent it after all: with its record, it's looked for again.
  assert.deepEqual(across.left('9'.repeat(32), hash('5')), { ok: true })
  assert.equal(state('9'), 'asked')
})
test('only what was seen leaving is shown to its owner', async () => {
  assert.deepEqual(
    across.to(OWNER).map((c) => c.units),
    ['5000000'],
  )
  assert.deepEqual(across.to(OTHER), [])
})
