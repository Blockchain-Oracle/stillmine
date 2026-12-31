import assert from 'node:assert/strict'
import { test } from 'node:test'
import { atMinute, LINK, minuteIn, minuteOf, TIME, USDC } from '../config/index.ts'
import type { Action } from '../flow/action.ts'
import { cleanAmount, memoFrom } from './check.ts'
import { checkReceiver, checkTyped, goesByLink, sentLately } from './receiver.ts'

test('an amount never grows or shrinks because of how it was written', () => {
  const typed = {
    '12.5': '12.5',
    '12,5': '12.5',
    '12.5,': '12.5',
    '1.2.3': '1.2',
    '1 000': '1000',
    '.5': '.5',
  }
  for (const [text, want] of Object.entries(typed)) assert.equal(cleanAmount(text), want)
})

test('digits from any keyboard are the same number', () => {
  for (const text of ['١٢٫٥', '۱۲٫۵', '१२.५', '１２.５', '12,5']) assert.equal(cleanAmount(text), '12.5')
  // An exchange that gave 1048576 looks for exactly that.
  assert.deepEqual(memoFrom('١٠٤٨٥٧٦', 'id'), { kind: 'id', value: '1048576' })
  assert.deepEqual(memoFrom('عيد ١٢'), { kind: 'text', value: 'عيد ١٢' })
})

test('a memo that can’t go along is said, instead of asking for XLM first', () => {
  const memo = { kind: 'text', value: 'lunch' } as const
  const fresh = { opened: false, coins: [], memo: false }
  assert.equal(checkReceiver(fresh, 'native', 50_0000000n, { to: ANA, memo }), 'no-memo-there')
  assert.equal(checkReceiver(fresh, 'native', 50_0000000n, { to: ANA }), undefined)
  assert.equal(checkReceiver(fresh, 'usdc', 50_0000000n, { to: ANA }), 'must-open-first')
  const inside = 'MA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVAAAAAAAAAAAAAJLK'
  assert.equal(checkReceiver(fresh, 'native', 50_0000000n, { to: inside }), 'not-open')
  const app = { to: 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC', from: ME, amount: '5' }
  const coin = { id: 'native', units: 90_0000000n, free: 90_0000000n }
  assert.equal(checkTyped({ ...app, coin, memo }), 'no-memo-there')
  assert.equal(checkTyped({ ...app, coin }), undefined)
})

const ME = 'GCVCY5KIXQ5DEZPWDNM3TJB3E46XVRXIFW5PBG7BJBGAKSY6ON7IJWQM'
const ANA = 'GCGS5Z5IKLO6RE34PMBZI5KB56FLPTQOAQZ4JX7V4KIAKWGTE57HT5AX'

test('money already leaving is said to be on its way, and nothing else is', () => {
  const coin = { id: 'usdc', units: 100_0000000n, free: 80_0000000n, leaving: 20_0000000n }
  const ask = (amount: string) => checkTyped({ to: ANA, from: ME, amount, coin })
  assert.equal(ask('80'), undefined)
  assert.equal(ask('100'), 'on-its-way')
  assert.equal(ask('101'), 'too-much')
  assert.equal(checkTyped({ to: ANA, from: ME, amount: '99', coin: { ...coin, leaving: 0n } }), 'too-much')
})

test('the same payment asks first, and says if the first one is still going', () => {
  const what = { kind: 'send', coin: { id: 'native', code: 'XLM' }, amount: '10', to: ANA } as const
  const a = (state: Action['state'], at: number) => ({ state, at, what }) as Action
  assert.deepEqual(sentLately(what, [a('waiting', 5)], [], TIME.same * 9), { at: 5, is: 'going' })
  assert.deepEqual(sentLately(what, [a('done', 5)], [], 10), { at: 5, is: 'over' })
  assert.equal(sentLately(what, [a('done', 5)], [], TIME.same * 9), undefined)
})

test('a refused payment counts for as long as its approval works', () => {
  const what = { kind: 'send', coin: { id: 'native', code: 'XLM' }, amount: '10', to: ANA } as const
  const failed = (more: Partial<Action> = {}) => ({ state: 'failed', at: 5, what, ...more }) as Action
  // Only our server says it never sent it. If that's a lie, both would arrive.
  assert.deepEqual(sentLately(what, [failed()], [], 10), { at: 5, is: 'open' })
  // Another amount, or another coin, is still a second payment to the same person.
  const other = { ...what, amount: '25', coin: { id: 'usdc', code: 'USDC' } }
  assert.deepEqual(sentLately(other, [failed()], [], 10), { at: 5, is: 'open' })
  assert.equal(sentLately({ ...what, to: ME }, [failed()], [], 10), undefined)
  // Every approval has ended, so nothing can arrive any more.
  assert.equal(sentLately(what, [failed({ final: true })], [], 10), undefined)
  // Whoever takes a link isn't known, so any two of them count. A payment to a person isn't one of them.
  const link = { ...what, to: '', link: 9 }
  assert.deepEqual(sentLately(link, [failed({ what: { ...link, to: ANA } })], [], 10), { at: 5, is: 'open' })
  assert.equal(sentLately(link, [failed()], [], 10), undefined)
})

test('by link nobody is named, and the bit of XLM that goes along has to be there', () => {
  const link = minuteIn(7, Date.UTC(2026, 11, 26, 9, 12))
  const ask = (amount: string, id: string, free: bigint, xlm?: bigint) =>
    checkTyped({ to: '', from: ME, amount, link, coin: { id, units: 90_0000000n, free }, xlm })
  assert.equal(ask('20', 'native', 50_0000000n), undefined)
  assert.equal(ask('49.5', 'native', 50_0000000n), 'needs-xlm')
  assert.equal(ask('60', 'native', 50_0000000n), 'too-much')
  assert.equal(ask('20', USDC.testnet, 90_0000000n, 5_0000000n), undefined)
  assert.equal(ask('20', USDC.testnet, 90_0000000n, 1_0000000n), 'needs-xlm')
  assert.equal(ask('20', USDC.testnet, 90_0000000n), 'needs-xlm')
})

test('only coins every new wallet has room for go by link', () => {
  assert.ok(goesByLink('testnet', 'native') && goesByLink('testnet', USDC.testnet))
  assert.ok(!goesByLink('testnet', USDC.mainnet) && !goesByLink('mainnet', USDC.testnet))
  assert.ok(!goesByLink('testnet', `AQUA:${ANA}`))
})

test('a link goes back on a whole hour, never sooner than was promised', () => {
  const now = Date.UTC(2026, 11, 26, 9, 12)
  for (const days of LINK.days) {
    const back = atMinute(minuteIn(days, now))
    assert.equal(back % 3_600_000, 0)
    assert.ok(back - now >= days * 86_400_000 && back - now < days * 86_400_000 + 3_600_000)
  }
  // On the hour already: that very hour, not the next.
  assert.equal(atMinute(minuteIn(1, Date.UTC(2026, 11, 26, 9))), Date.UTC(2026, 11, 27, 9))
  assert.equal(minuteOf(atMinute(123_456)), 123_456)
})
