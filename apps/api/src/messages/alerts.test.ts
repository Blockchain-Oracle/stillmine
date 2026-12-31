import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Alert } from '@stillmine/core/alerts'
import type { Message } from './send.ts'

process.env.DATA = ':memory:'
const { Messages, waitsFrom } = await import('./index.ts')
const { bells } = await import('./store.ts')

const hex = (n: number) => n.toString(16).padStart(32, '0')
const TOKEN = 'ab'.repeat(32)
let devices = 0
const alert = (n: number, more: Partial<Alert> = {}): Alert => ({
  ...{ id: hex(n), coin: `T${n}`, name: 'Lumens', up: true, usd: 0.12, said: 0.12, in: 'USD' },
  ...more,
})
const device = (all: Alert[], more: object = {}) => {
  const is = {
    device: hex(1_000 + ++devices),
    language: 'en',
    all,
    to: { kind: 'ios', token: TOKEN },
    ...more,
  }
  const from = waitsFrom(is)
  assert.ok(from)
  return from
}
const wait = () => new Promise((r) => setTimeout(r, 20))
function world(how: 'ok' | 'gone' | 'failed' = 'ok') {
  const got: Message[] = []
  const messages = new Messages({
    ios: async (_, m) => {
      got.push(m)
      return how
    },
  })
  const at = async (coin: string, usd: number) => {
    messages.prices(
      (c) => (c === coin ? usd : undefined),
      () => ({ day: '', by: '', of: { EUR: 0.9 } }),
    )
    await wait()
  }
  return { got, at }
}

test('goes off once, when the price is there and not before', async () => {
  const { got, at } = world()
  const w = device([alert(1)])
  assert.deepEqual(bells.save(w), {})
  await at('T1', 0.1199)
  assert.equal(got.length, 0)
  await at('T1', 0.1201)
  await at('T1', 0.13)
  await at('T1', 0.11)
  await at('T1', 0.1201)
  assert.equal(got.length, 1)
  assert.deepEqual([got[0]?.title, got[0]?.text], ['Lumens is at $0.1201', 'You asked to know at $0.12'])
  assert.deepEqual([got[0]?.opens, got[0]?.coin, got[0]?.mark], ['coin', 'T1', undefined])
  // The app says again what it waits for, and hears that this one is over.
  const went = bells.save(w)?.[hex(1)]
  assert.deepEqual([went?.usd, went?.told], [0.1201, true])
  await at('T1', 0.1301)
  assert.equal(got.length, 1)
})

test('falling is the other way round, and said in their own money', async () => {
  const { got, at } = world()
  bells.save(device([alert(2, { up: false, usd: 0.1, said: 0.09, in: 'EUR' })], { language: 'fr' }))
  await at('T2', 0.11)
  assert.equal(got.length, 0)
  await at('T2', 0.1)
  assert.equal(got[0]?.title, 'Lumens est à 0,0900\u00a0€')
  assert.equal(got[0]?.text, 'Vous vouliez le savoir à 0,09\u00a0€')
})

test('one that’s taken out of the list never goes off, and one that’s changed goes off where it is now', async () => {
  const { got, at } = world()
  const w = device([alert(3), alert(4)])
  bells.save(w)
  bells.save({ ...w, all: [alert(4, { usd: 0.2, said: 0.2 })] })
  await at('T3', 1)
  await at('T4', 0.15)
  assert.equal(got.length, 0)
  await at('T4', 0.2)
  assert.equal(got.length, 1)
  // Nothing left to wait for: nothing about that device stays.
  bells.save({ ...w, all: [] })
  assert.ok(!bells.knows(w.device))
})

test('without somewhere to send it, the app still hears that it went off', async () => {
  const { got, at } = world()
  const w = device([alert(5)], { to: undefined })
  bells.save(w)
  await at('T5', 0.5)
  assert.equal(got.length, 0)
  const went = bells.save(w)?.[hex(5)]
  assert.deepEqual([went?.usd, went?.told], [0.5, undefined])
})

test('a phone that’s gone isn’t sent anything more, and a message that failed is said in the app', async () => {
  const { at, got } = world('gone')
  const w = device([alert(6), alert(7)])
  bells.save(w)
  await at('T6', 1)
  await at('T7', 1)
  assert.equal(got.length, 1)
  assert.equal(bells.save(w)?.[hex(6)]?.told, undefined)
})

test('takes no shape that isn’t ours', () => {
  const good = { device: hex(1), all: [alert(8)] }
  assert.ok(waitsFrom(good))
  const no = (x: object) => assert.equal(waitsFrom({ ...good, ...x }), undefined, JSON.stringify(x))
  no({ device: 'me' })
  no({ all: Array.from({ length: 21 }, (_, i) => alert(100 + i)) })
  no({ all: [alert(8), alert(8)] })
  no({ to: { kind: 'web', token: 'https://localhost/ a b' } })
  no({ to: { kind: 'constructor', token: TOKEN } })
  for (const bad of [
    { usd: 0 },
    { usd: -1 },
    { usd: '1' },
    { said: Number.NaN },
    { in: 'XXX' },
    { coin: 'a b' },
    { up: 1 },
    { name: '' },
    { name: 'x'.repeat(41) },
  ])
    no({ all: [{ ...alert(8), ...bad }] })
  // What can't be seen is taken out of a name.
  assert.equal(waitsFrom({ ...good, all: [alert(8, { name: 'Lu\u202emens\n' })] })?.all[0]?.name, 'Lumens')
})
