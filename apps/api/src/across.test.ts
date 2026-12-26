/** Dollars on their way here: what our server believes, what it doesn't, and that none of them ever counts twice. */
import assert from 'node:assert/strict'
import { after, beforeEach, test } from 'node:test'
import { markOf } from '@stillmine/core/across/bring-solana'
import { meantFor } from '@stillmine/core/across/circle'
import type { Announced } from '@stillmine/core/across/coming'
import { fromLetters, inHex } from '@stillmine/core/across/letters'
import { bytesOf } from '@stillmine/core/address'
import { guardAddress } from '@stillmine/core/chain'
import { BRIDGE, NETWORKS } from '@stillmine/core/config'
import { CIRCLE, placeAt, SOLANA } from '@stillmine/core/config/others'
import type { Settings } from './settings.ts'
import type { Transfer } from './store.ts'

process.env.DATA = ':memory:'
const { close, perVisitor, transfers } = await import('./store.ts')
const { Across } = await import('./across.ts')
after(close)

const NET = 'testnet'
const OWNER = 'GCSSSSENYB5B25I3SFRXRNFCSF3QR4WIT6WOX5HFWY5LKDXFM5SG2LQS'
const OTHER = 'GCVCY5KIXQ5DEZPWDNM3TJB3E46XVRXIFW5PBG7BJBGAKSY6ON7IJWQM'
const BY = '0x40FA4BcD07e1FB3E9E112B04E4677390c97ac410'
/** Circle's own programs there: the one that keeps its words, and the one for the money. */
const WORDS = 'CCTPV2Sm4AdWt5296sk4P66VBZ7bEhcARwFaaS9YPbeC'
const MONEY = 'CCTPV2vPZJS2u2BBsUoscuikbYjnpFmbFsvVuJdgUMQe'
const SOL = 'BRRQ4qUdTgWtoGQBV6bpQgFeYWBe4iP1FdRSd4ahPEqo'
const { factory = '', passphrase } = NETWORKS[NET]
const GUARD = guardAddress(factory, '1'.repeat(64), 0, passphrase)
const settings = { network: NET } as Settings
const wallets = { guardOf: async (g: string) => (g === GUARD ? { owner: OWNER } : undefined) }
const across = new Across({ ours: undefined as never, wallets: wallets as never, settings })
const step = (id: string) => across['step'](transfers.get(NET, id) as Transfer)
const onSolana = (...ids: string[]) =>
  across['onSolana'](ids.map((id) => transfers.get(NET, id.repeat(32)) as Transfer))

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

/** What a node on Arc or on Solana says. */
let node: Record<string, (params: unknown[]) => unknown> = {}
beforeEach(() => {
  node = { eth_blockNumber: () => '0x80', eth_getLogs: () => [], eth_getTransactionReceipt: () => null }
})
globalThis.fetch = (async (_, p) => {
  const { method, params } = JSON.parse(String(p?.body))
  const says = node[method]
  if (!says) throw new TypeError('Nobody there')
  return new Response(JSON.stringify({ result: says(params) }))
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
    { from: 'solana' },
    { from: 'tron' as never },
    { from: 'toString' as never },
    { from: 'solana', by: SOL, hash: hash('1') },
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
  await across.left('8'.repeat(32), hash('6'))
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
  assert.deepEqual(await across.left('9'.repeat(32), hash('5')), { ok: true })
  assert.equal(state('9'), 'asked')
})
test('only what was seen leaving is shown to its owner', async () => {
  assert.deepEqual(
    across.to(OWNER).map((c) => c.units),
    ['5000000'],
  )
  assert.deepEqual(across.to(OTHER), [])
})

/** What Solana keeps about dollars that left it: Circle's words, in an account that only our number leads to. */
const leavesSolana = (id: string, to = OWNER) => {
  const n4 = (v: number) => v.toString(16).padStart(8, '0')
  const none = '0'.repeat(64)
  const [money, coin, by] = [MONEY, SOLANA[NET].usdc, SOL].map((a) => inHex(fromLetters(a) as Uint8Array))
  const head = [n4(1), n4(5), n4(27), none, money, none, mine, n4(2_000), n4(0)].join('')
  const body = [n4(1), coin, mine, n(2_000_000), by, n(0), n(0), n(0)].join('')
  const words = `${head}${body}${meantFor(to).slice(2)}`
  const long = Buffer.alloc(4)
  long.writeUInt32LE(words.length / 2)
  const data = Buffer.concat([Buffer.alloc(48), long, Buffer.from(words, 'hex')]).toString('base64')
  return ([all]: unknown[]) => ({
    context: { slot: 1 },
    value: (all as string[]).map((a) =>
      a === markOf(id) ? { owner: WORDS, lamports: 1, executable: false, data: [data, 'base64'] } : null,
    ),
  })
}
const record = '5'.repeat(87)
/** A Solana that has come so far, and where nothing has left. */
const solana = (height = 100) => ({
  getEpochInfo: () => ({ blockHeight: height, absoluteSlot: height + 5_000 }),
  getMultipleAccounts: ([all]: unknown[]) => ({
    context: { slot: 1 },
    value: (all as string[]).map(() => null),
  }),
  getSignaturesForAddress: () => [{ signature: record, err: null }],
})
/** As if it had been asked for that long ago. */
const ago = (id: string, minutes: number) =>
  transfers.save({
    ...(transfers.get(NET, id.repeat(32)) as Transfer),
    made: Date.now() - minutes * 60_000,
  })
const fromSolana = (id: string, more: Partial<Announced> = {}) =>
  note(said(id, { from: 'solana', by: SOL, ...more }))

test('dollars leaving Solana are found by our own number for them, whoever closed the page', async () => {
  node = solana()
  assert.deepEqual(await fromSolana('5'), { ok: true })
  // The same letters, some large ones small: that's somebody else there.
  assert.equal((await fromSolana('5', { by: SOL.replace('B', 'b') })).ok, false)
  await onSolana('5')
  assert.equal(state('5'), 'asked')
  node.getMultipleAccounts = leavesSolana('5'.repeat(32))
  await onSolana('5')
  const t = transfers.get(NET, '5'.repeat(32))
  assert.deepEqual([t?.state, t?.units, t?.hash], ['left', '2000000', record])
})
test('a paper nobody signed is over in minutes there, and one for somebody else is never ours', async () => {
  node = { ...solana(), getMultipleAccounts: leavesSolana('4'.repeat(32), OTHER) }
  await fromSolana('4')
  await onSolana('4')
  assert.equal(state('4'), 'asked')
  ago('4', 16)
  node.getEpochInfo = solana(500).getEpochInfo
  await onSolana('4')
  assert.equal(state('4'), 'gone')
})
test('a node that’s behind never makes us say that nothing left', async () => {
  node = solana()
  await fromSolana('3')
  ago('3', 60)
  // An hour later by our clock, and by theirs a paper could still be taken.
  node = solana(300)
  await onSolana('3')
  assert.equal(state('3'), 'asked')
  // Whoever answers is told how far it has to have come.
  node = solana(500)
  const asked: unknown[] = []
  const { getMultipleAccounts } = solana()
  node.getMultipleAccounts = (p) => {
    asked.push((p[1] as { minContextSlot?: number }).minContextSlot)
    return getMultipleAccounts(p)
  }
  await onSolana('3')
  assert.deepEqual([asked, state('3')], [[5_500], 'gone'])
})
test('it left, and nobody has its record yet: it’s looked for until somebody does', async () => {
  node = solana()
  await fromSolana('2')
  ago('2', 60)
  node = { ...solana(9_000), getMultipleAccounts: leavesSolana('2'.repeat(32)) }
  for (const none of [
    () => [],
    () => {
      throw new TypeError('Nobody there')
    },
  ]) {
    node.getSignaturesForAddress = none
    await onSolana('2')
    assert.equal(state('2'), 'asked')
  }
  node.getSignaturesForAddress = solana().getSignaturesForAddress
  await onSolana('2')
  assert.equal(state('2'), 'left')
})
test('a second try days later has as long as the first one had', async () => {
  node = solana()
  await fromSolana('1')
  ago('1', 60)
  node = solana(9_000)
  await onSolana('1')
  assert.equal(state('1'), 'gone')
  await fromSolana('1')
  assert.deepEqual([state('1'), transfers.get(NET, '1'.repeat(32))?.block], ['asked', 8_980])
  ago('1', 16)
  await onSolana('1')
  assert.equal(state('1'), 'asked')
  // The page heard that it left, and says so with its record. That one is longer than any other network's.
  node = solana(20_000)
  await onSolana('1')
  assert.equal(state('1'), 'gone')
  assert.deepEqual(await across.left('1'.repeat(32), record), { ok: true })
  assert.deepEqual([state('1'), transfers.get(NET, '1'.repeat(32))?.block], ['asked', 19_980])
})
test('one question for all of them, and each gets its own answer', async () => {
  node = solana()
  await fromSolana('0')
  node.getMultipleAccounts = leavesSolana('0'.repeat(32))
  let n = 0
  const { getMultipleAccounts } = node
  node.getMultipleAccounts = (p) => {
    n++
    return getMultipleAccounts?.(p)
  }
  await onSolana('4', '0', '3')
  assert.deepEqual([n, state('0'), state('4'), state('3')], [1, 'left', 'gone', 'gone'])
})
test('a crowd on one network never holds up another', () => {
  const t = transfers.get(NET, 'b'.repeat(32)) as Transfer
  const long = Date.now() - 60_000
  for (let i = 0; i < 700; i++) {
    const id = `cc${String(i).padStart(30, '0')}`
    transfers.save({ ...t, id, from: 'solana', by: SOL, state: 'asked', next: long })
  }
  transfers.save({ ...t, state: 'asked', next: long + 1_000 })
  const due = transfers.due(NET)
  assert.ok(due.some((d) => d.id === t.id))
  assert.equal(due.filter((d) => d.from === 'solana' && d.state === 'asked').length, 100)
})
test('asking again counts as well, so nobody can keep us looking for nothing', async () => {
  const who = ['9.9.9.9']
  let n = 0
  while (n < 100 && (await across.note(said('b'), who)).ok) n++
  assert.equal(n, 30)
  assert.ok(!perVisitor.may(NET, 'across', who, { each: 30, all: 20_000 }))
})
