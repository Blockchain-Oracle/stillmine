/** Going over to a network where they have no wallet yet: all of it can be seen, and it's no way around the lock. */
import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import type { Passkeys } from '../keys/passkey.ts'
import type { OurServer } from '../server/index.ts'
import { createWallet, type Kept, type Saved } from './index.ts'

const saved: Saved = {
  ...{ network: 'testnet', owner: 'GA', guard: 'CA', name: 'Account 1', passkey: 'p', key: 'k' },
}
const there: Saved = { ...saved, network: 'mainnet', owner: 'GB', name: 'Account 2' }
async function device(more: Partial<Kept> = {}) {
  let on: Kept = { wallets: [saved], current: 'testnet GA', used: Date.now(), ...more }
  const open = async () => {
    const wallet = createWallet({
      keep: {
        read: async () => structuredClone(on),
        write: async (k) => {
          on = structuredClone(k)
        },
      },
      store: { all: async () => [], save: async () => undefined },
      passkeys: {} as Passkeys,
      server: {} as OurServer,
      base: 'http://localhost:1',
    })
    await wallet.start()
    return wallet
  }
  return { wallet: await open(), again: open, on: () => on }
}
// The live line keeps trying.
after(() => setTimeout(() => process.exit(), 50))

test('without a wallet there they visit, and nothing they could pay from comes along', async () => {
  const { wallet, on } = await device()
  await wallet.turn('mainnet')
  const { phase, wallet: has, visits, network } = wallet.get()
  assert.deepEqual([phase, has, network], ['visiting', undefined, 'mainnet'])
  assert.deepEqual(visits, { network: 'mainnet', owner: 'GA', name: 'Account 1' })
  await wallet.turn('testnet')
  assert.equal(wallet.get().phase, 'open')
  assert.equal(wallet.get().visits, undefined)
  assert.equal(on().away, undefined)
})
test('they’re still there after a reload, and back there from the first page', async () => {
  const d = await device()
  await d.wallet.turn('mainnet')
  const later = await d.again()
  assert.equal(later.get().phase, 'visiting')
  later.add('mainnet')
  assert.equal(later.get().phase, 'none')
  await later.back()
  assert.equal(later.get().phase, 'visiting')
})
test('with a wallet there, that one opens', async () => {
  const { wallet } = await device({ wallets: [saved, there] })
  await wallet.turn('mainnet')
  assert.deepEqual([wallet.get().phase, wallet.get().wallet?.owner], ['open', 'GB'])
})
test('a wallet nobody used for a while is locked, wherever they were', async () => {
  const d = await device()
  await d.wallet.turn('mainnet')
  d.on().used = Date.now() - 86_400_000
  await d.wallet.turn('testnet')
  assert.equal(d.wallet.get().phase, 'locked')
  assert.equal((await d.again()).get().phase, 'locked')
})
test('locking it from over there locks it', async () => {
  const { wallet } = await device()
  await wallet.turn('mainnet')
  await wallet.lock()
  assert.deepEqual([wallet.get().phase, wallet.get().wallet?.owner], ['locked', 'GA'])
})
