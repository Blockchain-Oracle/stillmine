import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Keypair } from '@stellar/stellar-sdk'

process.env.DATA = ':memory:'
const { TestMoney } = await import('./test-money.ts')

const XLM = 10_000_000n
/** An account of ours with this much, that hands out whatever it's asked for. */
function holding(xlm: bigint) {
  let balance = xlm * XLM
  const main = Keypair.random()
  const ours = {
    pool: { main },
    stellar: { ask: async () => ({ balance }), network: { friendbot: 'https://giver.invalid/' } },
    fromMain: async () => {
      balance -= 10_000n * XLM
      return true
    },
  }
  return { ours, left: () => balance / XLM }
}
const someone = () => Keypair.random().publicKey()
globalThis.fetch = (async () => new Response('', { status: 500 })) as typeof fetch

test('nobody gets all of the Testnet money by asking for many addresses', async () => {
  const { ours, left } = holding(1_000_000n)
  const money = new TestMoney(ours as never, { network: 'testnet', opens: { each: 20, all: 2_000 } })
  let got = 0
  for (let i = 0; i < 60; i++) if ((await money.give(someone(), ['one place'])).ok) got++
  assert.equal(got, 20)
  assert.equal(left(), 800_000n)
  assert.ok((await money.give(someone(), ['another place'])).ok)
})

test('what pays for everybody’s wallets is never given away', async () => {
  const { ours, left } = holding(100_000n)
  const money = new TestMoney(ours as never, { network: 'testnet', opens: { each: 100, all: 2_000 } })
  await money.stock()
  const answers = []
  for (let i = 0; i < 30; i++) answers.push(await money.give(someone(), [`place ${i}`]))
  assert.equal(left(), 30_000n)
  const last = answers.at(-1)
  assert.equal(last && !last.ok && last.reason.code, 'busy')
})
