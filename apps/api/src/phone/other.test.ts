/** A wallet for other networks on a phone: what it shows us, and what it can be asked. */
import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { OtherError } from '@stillmine/core/across/bring'
import type { ToBring } from '@stillmine/core/server'
import { type Line, seenOn, speaks } from './other.ts'

process.env.DATA = ':memory:'
const { bringFrom } = await import('./index.ts')
const { close } = await import('../store.ts')
after(close)

const [A, B] = ['0x40FA4BcD07e1FB3E9E112B04E4677390c97ac410', '0xfB6916095ca1df60bB79Ce92cE3Ea74c37c5d359']
const on = (chain: number, a: string) => `eip155:${chain}:${a.toLowerCase()}`

test('its first address counts, and only the networks where it’s that one', () => {
  assert.deepEqual(seenOn('testnet', [on(84_532, A), on(5_042_002, A), on(421_614, B)]), {
    address: A,
    places: ['base', 'arc'],
  })
  // The big networks aren't the test ones, and what isn't an address says nothing.
  for (const none of [[], [on(1, A)], ['eip155:84532:0x12'], [`stellar:testnet:${A}`], ['']])
    assert.equal(seenOn('testnet', none), undefined, String(none))
  assert.deepEqual(seenOn('mainnet', [on(1, A), on(8_453, A)])?.places, ['ethereum', 'base'])
})

const line = (more: Partial<Line> = {}): Line => ({
  accounts: () => [on(84_532, A), on(421_614, B)],
  ask: async () => 'done',
  ...more,
})
test('every question says which network it’s for', async () => {
  const asked: string[] = []
  const w = speaks(line({ ask: async (chain) => void asked.push(chain) }))
  await w.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: '0x14a34' }] })
  assert.equal(await w.request({ method: 'eth_chainId' }), 84_532)
  assert.deepEqual(await w.request({ method: 'eth_accounts' }), [A.toLowerCase()])
  await w.request({ method: 'eth_sendTransaction', params: [{}] })
  assert.deepEqual(asked, ['eip155:84532'])
})
test('nothing but sending ever reaches it', async () => {
  const w = speaks(line({ ask: () => assert.fail('It was asked') }))
  for (const method of ['personal_sign', 'eth_sign', 'eth_signTypedData_v4', 'wallet_addEthereumChain'])
    await assert.rejects(w.request({ method, params: [] }))
})
test('a no there is a no here, and one that let go says so', async () => {
  const says = async (e: unknown) => {
    const w = speaks(line({ ask: () => Promise.reject(e) }))
    const no = await w.request({ method: 'eth_sendTransaction' }).catch((x: OtherError) => x)
    return (no as OtherError).why
  }
  assert.equal(await says({ code: 5000, message: 'User rejected.' }), 'no')
  assert.equal(await says(new OtherError('gone')), 'gone')
  assert.equal(await says(new Error('Request expired. Please try again.')), 'other')
})

const OWNER = 'GCSSSSENYB5B25I3SFRXRNFCSF3QR4WIT6WOX5HFWY5LKDXFM5SG2LQS'
const GUARD = 'CDNG7HXAPBWICI2E3AUBP3YZWZELJLYSB6F5CC7WLDTLTHVM74SLRTHP'
test('a page can ask for dollars to an address here, and for nothing else', () => {
  const p: ToBring = {
    ...{ id: 'a'.repeat(32), owner: OWNER, guard: GUARD, from: 'arc' },
    ...{ units: '2000000', quick: true, most: '260' },
  }
  assert.deepEqual(bringFrom({ ...p, by: B, to: B } as ToBring), p)
  const no: Partial<ToBring>[] = [
    ...[{ owner: A }, { owner: GUARD }, { guard: OWNER }, { id: '' }, { from: 'x'.repeat(21) as never }],
    ...[{ units: '-1' }, { units: '1e9' }, { units: 2_000_000 as never }, { quick: 'yes' as never }],
    // More for Circle than one in a hundred is nothing anybody was shown.
    ...[{ most: '20001' }, { most: '' }, { most: undefined }],
  ]
  for (const bad of no) assert.equal(bringFrom({ ...p, ...bad }), undefined, JSON.stringify(bad))
})
