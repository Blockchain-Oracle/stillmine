/** A wallet for other networks on a phone: what it shows us, and what it can be asked. */
import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { OtherError } from '@stillmine/core/across/bring'
import { in64 } from '@stillmine/core/across/from-solana'
import { inLetters } from '@stillmine/core/across/letters'
import type { ToBring } from '@stillmine/core/server'
import { type Line, seenOn, signs, speaks } from './other.ts'

process.env.DATA = ':memory:'
const { bringFrom, cutOff } = await import('./index.ts')
const { close } = await import('../store.ts')
after(close)

const [A, B] = ['0x40FA4BcD07e1FB3E9E112B04E4677390c97ac410', '0xfB6916095ca1df60bB79Ce92cE3Ea74c37c5d359']
const S = 'BRRQ4qUdTgWtoGQBV6bpQgFeYWBe4iP1FdRSd4ahPEqo'
const S2 = 'FMNAWCgXYcvf9FxvQ113npFaH8TTvokh1J2Ho39b44gX'
const DEVNET = 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1'
const onSol = (a: string) => `${DEVNET}:${a}`
const on = (chain: number, a: string) => `eip155:${chain}:${a.toLowerCase()}`

test('its first address counts, and only the networks where it’s that one', () => {
  assert.deepEqual(seenOn('testnet', [on(84_532, A), on(5_042_002, A), on(421_614, B)]), { base: A, arc: A })
  // The big networks aren't the test ones, and what isn't an address says nothing.
  for (const none of [[], [on(1, A)], ['eip155:84532:0x12'], [`stellar:testnet:${A}`], ['']])
    assert.equal(seenOn('testnet', none), undefined, String(none))
  assert.deepEqual(seenOn('mainnet', [on(1, A), on(8_453, A)]), { ethereum: A, base: A })
})
test('Solana has an address of its own beside the others', () => {
  assert.deepEqual(seenOn('testnet', [onSol(S), on(84_532, A), onSol(S2)]), { solana: S, base: A })
  assert.deepEqual(seenOn('testnet', [onSol(S)]), { solana: S })
  // The big one isn't the test one, and an address of the other kind says nothing there.
  for (const none of [`solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp:${S}`, onSol(A), `eip155:84532:${S}`])
    assert.equal(seenOn('testnet', [none]), undefined, none)
})

const line = (more: Partial<Line> = {}): Line => ({
  accounts: () => [on(84_532, A), on(421_614, B)],
  ask: async () => 'done',
  ping: async () => undefined,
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

test('one for Solana is asked for a name on the paper, and either way it answers is understood', async () => {
  const [name, whole] = [new Uint8Array(64).fill(7), new Uint8Array(200).fill(1)]
  const asked: unknown[] = []
  const asks = (back: unknown) =>
    signs('testnet', {
      ...line({ accounts: () => [onSol(S), on(84_532, A)] }),
      ask: async (chain, what) => {
        asked.push([chain, what])
        return back
      },
    })
  assert.deepEqual(asks({}).accounts(), [S])
  // Only the name: it goes where the first one stands. The paper itself stays as it was.
  const signed = await asks({ signature: inLetters(name) }).sign(S, whole)
  assert.deepEqual([signed.slice(1, 65), signed.slice(65), signed[0]], [name, whole.slice(65), 1])
  assert.ok(whole.every((b) => b === 1))
  // The whole paper: it added something of its own.
  const other = new Uint8Array(210).fill(3)
  assert.deepEqual(await asks({ signature: inLetters(name), transaction: in64(other) }).sign(S, whole), other)
  assert.deepEqual(asked[0], [
    DEVNET,
    { method: 'solana_signTransaction', params: { transaction: in64(whole), pubkey: S } },
  ])
  for (const bad of [undefined, {}, { signature: 'abc' }])
    await assert.rejects(asks(bad).sign(S, whole), (e: OtherError) => e.why === 'other')
})
test('it waits for a wallet to be open, and never for good', async () => {
  const awake = (ping: Line['ping']) => signs('testnet', line({ ping }), 60).awake?.()
  const began = Date.now()
  await awake(async () => undefined)
  assert.ok(Date.now() - began < 50)
  // One that never answers, or can't, is asked all the same: that wakes some of them.
  await awake(() => new Promise(() => {}))
  await awake(() => Promise.reject(new Error('No answer')))
  assert.ok(Date.now() - began >= 118)
})
test('a line that broke at the last yes never says that nothing was sent', () => {
  const at = (step: 'moving' | 'allowed' | 'sending' | 'signed') => cutOff({ id: 'a', step }, 'gone')
  assert.deepEqual(
    [at('moving'), at('allowed'), at('sending'), at('signed')],
    ['gone', 'gone', 'unsure', 'unsure'],
  )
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
