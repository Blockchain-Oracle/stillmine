/** Several wallets on one device, and what someone chose. Nothing here asks Stellar. */
import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import type { Passkeys } from '../keys/passkey.ts'
import type { OurServer } from '../server/index.ts'
import { createWallet, type Kept, type Saved, walletId } from './index.ts'

const saved = (owner: string, network: Saved['network'] = 'testnet'): Saved => ({
  ...{ network, owner, guard: `C${owner}`, name: owner, passkey: owner, key: owner },
})
const [A, B] = [saved('A'), saved('B')]
const A_REAL = saved('A', 'mainnet')

async function device(first: Kept) {
  let on = first
  const nobody = new Proxy({}, { get: () => async () => undefined })
  const w = createWallet({
    keep: {
      read: async () => structuredClone(on),
      write: async (k) => {
        on = structuredClone(k)
      },
    },
    store: { all: async () => [], save: async () => undefined },
    ...{ passkeys: nobody as Passkeys, server: nobody as OurServer, base: 'http://localhost:1' },
  })
  await w.start()
  return { w, on: () => on }
}
after(() => setTimeout(() => process.exit(), 50))

test('the same address on two networks is two wallets', async () => {
  const { w, on } = await device({ wallets: [A, B, A_REAL], current: walletId(A), used: Date.now() })
  await w.pick(A_REAL)
  assert.equal(w.get().wallet?.network, 'mainnet')
  assert.equal(w.get().network, 'mainnet')
  await w.rename('  Savings ')
  assert.deepEqual(
    on().wallets.map((x) => x.name),
    ['A', 'B', 'Savings'],
  )
  await w.forgetWallet()
  assert.deepEqual(on().wallets.map(walletId), ['testnet A', 'testnet B'])
  // There's always another one to show, never an empty page.
  assert.equal(w.get().phase, 'open')
  assert.equal(w.get().wallet?.owner, 'A')
})

test('the other network opens the wallet they used there last', async () => {
  const B_REAL = saved('B', 'mainnet')
  const { w } = await device({ wallets: [A, B, A_REAL, B_REAL], current: walletId(A), used: Date.now() })
  await w.turn('mainnet')
  // The same address, while none was used there yet.
  assert.deepEqual([w.get().wallet?.owner, w.get().network], ['A', 'mainnet'])
  await w.pick(B_REAL)
  await w.turn('testnet')
  assert.deepEqual([w.get().wallet?.owner, w.get().network], ['A', 'testnet'])
  await w.turn('mainnet')
  assert.deepEqual([w.get().wallet?.owner, w.get().network], ['B', 'mainnet'])
})

test('a network without a wallet starts at its first page, with a way back', async () => {
  const { w } = await device({ wallets: [A], current: walletId(A), used: Date.now() })
  await w.turn('mainnet')
  assert.deepEqual([w.get().phase, w.get().network, w.get().adding], ['none', 'mainnet', true])
  await w.turn('testnet')
  assert.deepEqual([w.get().phase, w.get().wallet?.owner], ['open', 'A'])
})

test('adding one more has a way back, and nothing is lost on the way', async () => {
  const { w, on } = await device({ wallets: [A, B], current: walletId(B), used: Date.now() })
  w.add('testnet')
  assert.deepEqual([w.get().phase, w.get().adding, w.get().wallet], ['none', true, undefined])
  await w.back()
  assert.equal(w.get().wallet?.owner, 'B')
  assert.equal(on().wallets.length, 2)
})

test('a device from before there could be several still opens', async () => {
  const { w } = await device({ wallets: [A, B], current: 'B', used: Date.now() })
  assert.equal(w.get().wallet?.owner, 'B')
})

test('what they chose stays, and one window’s choice never undoes another’s', async () => {
  const { w, on } = await device({ wallets: [A], current: walletId(A), used: Date.now() })
  await w.prefer({ currency: 'NGN' })
  await w.prefer((p) => ({ hiddenCoins: [...p.hiddenCoins, 'testnet X:Y'] }))
  assert.equal(w.get().prefs.currency, 'NGN')
  assert.deepEqual(on().prefs?.hiddenCoins, ['testnet X:Y'])
  await w.savePerson({ network: 'testnet', name: 'Zoe', address: 'Z', at: 1 })
  await w.savePerson({ network: 'testnet', name: 'Ben', address: 'B', at: 1 })
  await w.savePerson({ network: 'testnet', name: 'Zed', address: 'Z', at: 2 })
  assert.deepEqual(
    w.get().people.map((p) => p.name),
    ['Ben', 'Zed'],
  )
})

test('it locks after the time they chose', async () => {
  const minute = { lock: 60_000 }
  const { w } = await device({ wallets: [A], current: walletId(A), used: Date.now() - 61_000, prefs: minute })
  assert.equal(w.get().phase, 'locked')
  await w.pick(B)
  assert.equal(w.get().phase, 'locked')
})
