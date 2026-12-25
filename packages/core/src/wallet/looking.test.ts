/** Looking at an address from someone's own wallet: it's remembered, it changes nothing, and it's no way around the lock. */
import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import type { Passkeys } from '../keys/passkey.ts'
import type { OurServer } from '../server/index.ts'
import { createWallet, type Kept, type Outside, type Saved, TheirsError } from './index.ts'

const OWNER = 'GCVCY5KIXQ5DEZPWDNM3TJB3E46XVRXIFW5PBG7BJBGAKSY6ON7IJWQM'
const VARIAL = { id: 'varial', name: 'Varial' }
const saved: Saved = {
  ...{ network: 'testnet', owner: 'GA', guard: 'CA', name: 'Account 1', passkey: 'p', key: 'k' },
}
const outside = (more: Partial<Outside> = {}): Outside => ({
  list: async () => [VARIAL],
  connect: async () => OWNER,
  sign: async () => {
    throw new TheirsError('refused')
  },
  ...more,
})
function device(first: Kept, theirs?: Outside) {
  let on = first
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
    ...(theirs && { outside: theirs }),
  })
  return { wallet, on: () => on, lockElsewhere: () => Object.assign(on, { used: 0 }) }
}

// One of them opens the live line, which keeps trying.
after(() => setTimeout(() => process.exit(), 50))

test('a connected address is looked at, and remembered without any secret', async () => {
  const d = device({ wallets: [], used: 0 }, outside())
  await d.wallet.connect('testnet', VARIAL)
  assert.equal(d.wallet.get().phase, 'looking')
  assert.equal(d.wallet.get().looking?.owner, OWNER)
  assert.deepEqual(Object.keys(d.on().looking ?? {}).sort(), ['at', 'by', 'network', 'owner'])
  await d.wallet.disconnect()
  assert.equal(d.wallet.get().phase, 'none')
  assert.equal(d.on().looking, undefined)
})
test('a no in their wallet leaves everything as it was', async () => {
  const no = outside({
    connect: async () => {
      throw new TheirsError('refused')
    },
  })
  const d = device({ wallets: [], used: 0 }, no)
  await assert.rejects(d.wallet.connect('testnet', VARIAL), TheirsError)
  assert.equal(d.on().looking, undefined)
})
test('from looking, a wallet nobody used for a while is still locked', async () => {
  const d = device({ wallets: [saved], current: 'testnet GA', used: Date.now() - 86_400_000 }, outside())
  await d.wallet.connect('testnet', VARIAL)
  await d.wallet.pick(saved)
  assert.equal(d.wallet.get().phase, 'locked')
})
test('and so is one another window has just locked', async () => {
  const d = device({ wallets: [saved], current: 'testnet GA', used: Date.now() }, outside())
  await d.wallet.connect('testnet', VARIAL)
  d.lockElsewhere()
  await d.wallet.pick(saved)
  assert.equal(d.wallet.get().phase, 'locked')
})
test('without other wallets to reach, there’s nothing to connect', async () => {
  const d = device({ wallets: [], used: 0 })
  assert.deepEqual(await d.wallet.theirWallets(), [])
  await assert.rejects(d.wallet.connect('testnet', VARIAL), TheirsError)
})
