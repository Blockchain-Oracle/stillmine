/** Wallets for Solana in a browser: hearing them in either order, and believing nothing that they hand over. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { OtherError } from './bring.ts'
import { listen, solanaIn } from './standard.ts'

const BY = 'BRRQ4qUdTgWtoGQBV6bpQgFeYWBe4iP1FdRSd4ahPEqo'
const OTHER = 'FMNAWCgXYcvf9FxvQ113npFaH8TTvokh1J2Ho39b44gX'
const WHOLE = new Uint8Array([1, 2, 3])
const DEVNET = 'solana:devnet'
const account = (address: string, chains = [DEVNET]) => ({ address, chains })

/** One that only shows its address once it was asked, like the real ones. */
function theirs(
  p: { shows?: object[]; connects?: () => Promise<unknown>; signs?: () => Promise<unknown> } = {},
) {
  const asked: unknown[] = []
  const w = {
    ...{ name: 'Sol', icon: 'data:image/png;base64,', chains: ['solana:mainnet', DEVNET] },
    accounts: [] as object[],
    features: {
      'standard:connect': {
        connect: async () => {
          await p.connects?.()
          w.accounts = p.shows ?? [account(BY)]
          return { accounts: w.accounts }
        },
      },
      'solana:signTransaction': {
        supportedTransactionVersions: ['legacy', 0],
        signTransaction: async (one: unknown) => {
          asked.push(one)
          return p.signs ? p.signs() : [{ signedTransaction: WHOLE }]
        },
      },
    },
  }
  return { w, asked }
}
const it = (w: unknown) => {
  const found = solanaIn('testnet', w)
  assert.ok(found)
  return found.wallet
}
const why = (is: OtherError['why']) => (e: unknown) => e instanceof OtherError && e.why === is

test('one that was there first and one that comes later are both heard, and none after we’ve gone', () => {
  const page = new EventTarget()
  const heard: string[] = []
  const says = (name: string) =>
    page.dispatchEvent(
      new CustomEvent('wallet-standard:register-wallet', {
        detail: (api: { register: (w: unknown) => void }) => api.register(name),
      }),
    )
  page.addEventListener('wallet-standard:app-ready', (e) =>
    (e as CustomEvent<{ register: (w: unknown) => void }>).detail.register('first'),
  )
  const stop = listen(page, (w) => void heard.push(w as string))
  says('later')
  page.dispatchEvent(new CustomEvent('wallet-standard:register-wallet', { detail: 'nonsense' }))
  stop()
  says('too late')
  assert.deepEqual(heard, ['first', 'later'])
})
test('one that isn’t for Solana, or can’t sign what we write, isn’t shown', () => {
  const { w } = theirs()
  const { 'solana:signTransaction': signs, ...rest } = w.features
  for (const bad of [
    undefined,
    { ...w, name: 7 },
    { ...w, chains: ['stellar:testnet'] },
    { ...w, chains: ['solana:mainnet'] },
    { ...w, features: rest },
    {
      ...w,
      features: {
        ...w.features,
        'solana:signTransaction': { ...signs, supportedTransactionVersions: ['legacy'] },
      },
    },
  ])
    assert.equal(solanaIn('testnet', bad), undefined)
})
test('it’s asked for its address, then for a yes, by that address and on the right network', async () => {
  const { w, asked } = theirs()
  const wallet = it(w)
  assert.deepEqual(wallet.accounts(), [])
  assert.equal(await wallet.open(), BY)
  assert.equal(await wallet.sign(BY, WHOLE), WHOLE)
  assert.deepEqual(asked, [{ account: account(BY), transaction: WHOLE, chain: DEVNET }])
})
test('only addresses that can be used here count', async () => {
  const { w } = theirs({ shows: [{ address: '0x12' }, account(OTHER, ['solana:mainnet']), account(BY)] })
  assert.equal(await it(w).open(), BY)
  await assert.rejects(it(theirs({ shows: [] }).w).open(), why('other'))
})
test('a no, another address by now, and something that isn’t a paper', async () => {
  const no = () => Promise.reject(new Error('User rejected the request.'))
  await assert.rejects(it(theirs({ connects: no }).w).open(), why('no'))
  const says = it(theirs({ signs: no }).w)
  await says.open()
  await assert.rejects(says.sign(BY, WHOLE), why('no'))
  await assert.rejects(says.sign(OTHER, WHOLE), why('changed'))
  const odd = it(theirs({ signs: async () => [{ signedTransaction: 'abc' }] }).w)
  await odd.open()
  await assert.rejects(odd.sign(BY, WHOLE), why('other'))
})
