import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Coming } from '@stillmine/core/across/coming'
import { FIRST_COINS } from '@stillmine/core/config'
import type { Message as Live } from '../live.ts'
import type { Message, Sent } from './send.ts'
import { saying } from './words.ts'

process.env.DATA = ':memory:'
const { Messages, phoneFrom, turn } = await import('./index.ts')

const ANA = `G${'A'.repeat(52)}WHF`
const BEN = 'GCGS5Z5IKLO6RE34PMBZI5KB56FLPTQOAQZ4JX7V4KIAKWGTE57HT5AX'
const TOKEN = 'ab'.repeat(32)
const SITE = '5e'.repeat(16)
/** What the phone calls that address, and that site. */
const [MARK, THERE] = ['a1'.repeat(16), 'b2'.repeat(16)]
const came = (more: Partial<Extract<Live, { type: 'received' }>> = {}): Live => ({
  ...{ type: 'received', network: 'testnet', owner: ANA, coin: 'native', units: '200000000' },
  ...{ from: BEN, hash: 'cafe', block: 1, ...more },
})
const wait = () => new Promise((r) => setTimeout(r, 20))
function phones(how: Sent = 'ok') {
  const got: (Message & { to: string })[] = []
  const messages = new Messages({
    ios: async (to, m) => {
      got.push({ ...m, to: to.token })
      return how
    },
  })
  const phone = { token: TOKEN, kind: 'ios', language: 'en' } as const
  messages.want(phone, [
    { network: 'testnet', about: ANA, mark: MARK },
    { network: 'testnet', about: SITE, mark: THERE },
  ])
  return { messages, got, phone }
}

test('money from a person is told, with what came and from whom', async () => {
  const { messages, got } = phones()
  messages.hear(came())
  await wait()
  assert.equal(got.length, 1)
  assert.deepEqual([got[0]?.title, got[0]?.text], ['+20\u00a0XLM', 'From GCGS…T5AX'])
  assert.deepEqual([got[0]?.opens, got[0]?.hash, got[0]?.mark], ['activity', 'cafe', MARK])
})

test('dust, made-up coins, a swap paying out and somebody else’s money are not', async () => {
  const { messages, got } = phones()
  messages.hear(came({ units: '1' }))
  messages.hear(came({ coin: `USDC:${ANA}` }))
  messages.hear(came({ from: `C${'A'.repeat(55)}` }))
  messages.hear(came({ owner: BEN, from: ANA }))
  messages.hear(came({ network: 'mainnet' }))
  await wait()
  assert.equal(got.length, 0)
})

test('nobody can make a phone buzz all day', async () => {
  const { messages, got } = phones()
  for (let i = 0; i < 40; i++) messages.hear(came({ hash: `${i}` }))
  await wait()
  assert.equal(got.length, 12)
  // What a site asks for still comes through.
  messages.asks({ network: 'testnet', owner: ANA, site: SITE, name: 'market.example', left: 1_000 })
  await wait()
  assert.match(got.at(-1)?.text ?? '', /^market\.example: /)
  // Neither can specks hide a real payment. Slightly bigger specks don't count as one.
  messages.hear(came({ units: '200000001' }))
  messages.hear(came({ units: '20000000000', hash: 'real' }))
  await wait()
  assert.equal(got.length, 14)
  assert.equal(got.at(-1)?.title, '+2,000\u00a0XLM')
})

test('a stall with many customers hears of each, and a crowd of specks ends too', async () => {
  const { messages, got } = phones()
  const from = (i: number) => `G${String(i).padStart(55, 'A')}`
  for (let i = 0; i < 40; i++) messages.hear(came({ from: from(i), hash: `${i}` }))
  await wait()
  assert.equal(got.length, 40)
  for (let i = 40; i < 200; i++) messages.hear(came({ from: from(i), hash: `${i}` }))
  await wait()
  assert.equal(got.length, 60)
})

test('a site can’t either', async () => {
  const { messages, got } = phones()
  for (let i = 0; i < 80; i++)
    messages.asks({ network: 'testnet', owner: ANA, site: SITE, name: 'market.example', left: 10 })
  await wait()
  assert.equal(got.length, 30)
})

test('two coins in one payment are both told', async () => {
  const { messages, got } = phones()
  messages.hear(came())
  messages.hear(came({ coin: FIRST_COINS.testnet.find((c) => c !== 'native') as string }))
  await wait()
  assert.equal(new Set(got.map((m) => m.about)).size, 2)
})

test('dollars from another network: what arrived, after Circle has kept its part', async () => {
  const { messages, got } = phones()
  const coming: Coming = {
    id: 'x',
    from: 'base',
    by: '0x',
    units: '20000000',
    came: '19998600',
    quick: true,
    state: 'here',
    made: 1,
    here: 'cafe',
  }
  messages.hear({ type: 'across', network: 'testnet', owner: ANA, coming })
  await wait()
  assert.deepEqual([got[0]?.title, got[0]?.text], ['+19.9986\u00a0USDC', 'From Base'])
})

test('nothing in a message says whose it is, or which site it’s about', async () => {
  const { messages, got } = phones()
  messages.asks({ network: 'testnet', owner: ANA, site: SITE, name: 'market.example', left: 1_000 })
  messages.hear(came())
  await wait()
  assert.equal(got.length, 2)
  for (const { to: _, ...m } of got) {
    assert.ok(!JSON.stringify(m).includes(ANA))
    assert.ok(!JSON.stringify(m).includes(SITE))
    assert.ok(m.about.length <= 64)
  }
})

test('every loan gets its turn, however many there are', () => {
  const all = ['a', 'b', 'c', 'd', 'e']
  const first = turn(all, 0, 2)
  const second = turn(all, first.next, 2)
  const third = turn(all, second.next, 2)
  assert.deepEqual([first.now, second.now, third.now].flat(), all)
  assert.deepEqual(turn(all, third.next, 2).now, ['a', 'b'])
  assert.deepEqual(turn([], 3).now, [])
})

test('a phone that threw the app away is forgotten, and so is one that wants nothing more', async () => {
  const { messages, got, phone } = phones('gone')
  messages.hear(came())
  await wait()
  messages.hear(came())
  await wait()
  assert.equal(got.length, 1)
  messages.want(phone, [{ network: 'testnet', about: ANA, mark: MARK }])
  assert.ok(messages.owners('testnet').has(ANA))
  messages.want(phone, [])
  assert.equal(messages.owners('testnet').size, 0)
})

test('what a site asks is only for the phone that connected it', async () => {
  const { messages, got } = phones()
  // Somebody who knows the address, as everybody can, and not the site's number.
  messages.want({ token: 'cd'.repeat(32), kind: 'ios', language: 'en' }, [
    { network: 'testnet', about: ANA, mark: MARK },
  ])
  messages.asks({ network: 'testnet', owner: ANA, site: SITE, name: 'market.example', left: 1_000 })
  await wait()
  assert.deepEqual(
    got.map((m) => [m.to, m.mark, m.opens]),
    [[TOKEN, THERE, 'site']],
  )
  // A site's number isn't somebody whose money we'd look for.
  assert.deepEqual([...messages.owners('testnet')], [ANA])
  messages.want({ token: 'cd'.repeat(32), kind: 'ios', language: 'en' }, [])
})

test('what an app says about itself is looked at first', () => {
  assert.equal(phoneFrom({ token: 'x', kind: 'ios' }), undefined)
  assert.equal(phoneFrom({ token: TOKEN, kind: 'fridge' }), undefined)
  assert.equal(phoneFrom({ token: TOKEN, kind: 'ios', language: 'xx' })?.phone.language, 'en')
  const said = {
    token: TOKEN,
    kind: 'ios',
    addresses: [
      { network: 'testnet', id: BEN, mark: MARK },
      { network: 'testnet', id: ANA },
      { network: 'x', id: BEN, mark: MARK },
      7,
    ],
  }
  assert.deepEqual(phoneFrom({ ...said, sites: [{ network: 'testnet', id: 'x', mark: MARK }] })?.wants, [
    { network: 'testnet', about: BEN, mark: MARK },
  ])
})

test('no digit of an amount changes, in any language', () => {
  const news = { what: 'came', amount: '1234567890123.1234567', code: 'XLM', from: '$& {w}' } as const
  assert.equal(saying('en', news).title, '+1,234,567,890,123.1234567\u00a0XLM')
  assert.equal(saying('en', news).text, 'From $& {w}')
  assert.match(saying('ar', news).title, /^\u2066\+1.*\u2069$/)
})

test('how a round went is told to those who were in it, in dollars', async () => {
  const { messages, got, phone } = phones()
  const round = { coin: 'BTC', minutes: 5, start: 1_798_640_700 } as const
  const [who, dollar] = [`C${'A'.repeat(55)}`, 10_000_000n]
  const paid = (went: 'up' | 'down' | 'back', sum: string, up: bigint, to = ANA) =>
    messages.paid(
      'testnet',
      { type: 'paid', round, who, got: sum, went, hash: 'cafe' },
      { who, to, up: up * dollar, down: 0n },
    )
  paid('up', '310099999', 20n)
  paid('down', '0', 20n)
  paid('back', '200000000', 20n)
  paid('up', '310100000', 20n, BEN)
  await wait()
  assert.deepEqual(
    got.map((m) => [m.title, m.text]),
    [
      ['You won $11', 'Bitcoin went up'],
      ['You lost $20', 'Bitcoin went down'],
      ['You got your $20 back', 'Nobody won on Bitcoin'],
    ],
  )
  assert.deepEqual([got[0]?.opens, got[0]?.round, got[0]?.mark], ['round', 'BTC-5-1798640700', MARK])
  // A phone that only wants to hear of money isn't told.
  messages.want(phone, [{ network: 'testnet', about: ANA, mark: MARK, only: ['money', 'loan'] }])
  paid('up', '310100000', 20n)
  await wait()
  assert.equal(got.length, 3)
  messages.want(phone, [{ network: 'testnet', about: ANA, mark: MARK, only: ['round'] }])
  paid('up', '310110000', 20n)
  messages.hear(came())
  await wait()
  assert.deepEqual([got.length, got[3]?.title], [4, 'You won $11.01'])
})
