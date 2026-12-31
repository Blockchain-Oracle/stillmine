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

test('an invalid destination never receives any of our Testnet money', async () => {
  const { ours, left } = holding(100_000n)
  const money = new TestMoney(ours as never, { network: 'testnet', opens: { each: 20, all: 2_000 } })
  assert.deepEqual(await money.give('not an address', ['invalid destination']), {
    ok: false,
    reason: { code: 'not-allowed' },
  })
  assert.equal(left(), 100_000n)
})

test('the same address cannot receive a second gift while the first is on its way', async () => {
  const { ours } = holding(100_000n)
  let finish: (done: boolean) => void = () => undefined
  const decision = new Promise<boolean>((done) => {
    finish = done
  })
  let sends = 0
  ours.fromMain = async () => {
    sends++
    return decision
  }
  const money = new TestMoney(ours as never, { network: 'testnet', opens: { each: 20, all: 2_000 } })
  const to = someone()
  const first = money.give(to, ['one concurrent gift'])
  assert.deepEqual(await money.give(to, ['another visitor']), { ok: false, reason: { code: 'limit' } })
  assert.equal(sends, 1)
  finish(true)
  assert.deepEqual(await first, { ok: true })
})

test('an unsuccessful gift can be tried again without waiting a day', async (c) => {
  const { ours, left } = holding(100_000n)
  const fromMain = c.mock.method(ours, 'fromMain', async () => false)
  const money = new TestMoney(ours as never, { network: 'testnet', opens: { each: 20, all: 2_000 } })
  const to = someone()
  assert.deepEqual(await money.give(to, ['retry a gift']), { ok: false, reason: { code: 'busy' } })
  fromMain.mock.restore()
  assert.deepEqual(await money.give(to, ['retry a gift']), { ok: true })
  assert.equal(left(), 90_000n)
})

test('an address gets another gift only after the full day has passed', async (c) => {
  c.mock.timers.enable({ apis: ['Date'], now: 1_800_000_000_000 })
  const { ours, left } = holding(100_000n)
  const money = new TestMoney(ours as never, { network: 'testnet', opens: { each: 20, all: 2_000 } })
  const to = someone()
  assert.deepEqual(await money.give(to, ['daily gift']), { ok: true })
  c.mock.timers.tick(86_400_000 - 1)
  assert.deepEqual(await money.give(to, ['daily gift']), { ok: false, reason: { code: 'limit' } })
  c.mock.timers.tick(1)
  assert.deepEqual(await money.give(to, ['daily gift']), { ok: true })
  assert.equal(left(), 80_000n)
})
