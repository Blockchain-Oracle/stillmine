import assert from 'node:assert/strict'
import { test } from 'node:test'
import { meaning, nearby } from './known.ts'
import { agreed, kindIn } from './memo.ts'
import { priceFrom } from './price.ts'

const HOUR = 3_600_000
const now = 1_000 * HOUR
const hour = (ago: number, coins: number, price: number) => ({
  timestamp: String(now - ago * HOUR),
  close: String(price),
  base_volume: String(coins),
  counter_volume: String(coins * price),
})

test('one small trade at a silly price doesn’t set it', () => {
  const p = priceFrom([hour(0, 0.01, 1_000), hour(1, 5_000, 1)], 1, now)
  assert.ok(p && p.usd < 1.1, String(p?.usd))
})
test('somebody trading with themselves doesn’t make a price', () => {
  assert.equal(priceFrom([hour(0, 0.000025, 1_000_000)], 1, now), undefined)
  assert.equal(priceFrom([hour(200, 5_000, 1)], 1, now), undefined)
})
test('a busy coin’s price is its newest one, and its change is over a day', () => {
  const p = priceFrom([hour(0, 50_000, 0.12), hour(5, 50_000, 0.11), hour(25, 50_000, 0.1)], 1, now)
  assert.equal(p?.usd.toFixed(4), '0.1200')
  assert.equal(p?.day.toFixed(2), '0.20')
  assert.equal(p?.at, now)
})

const paid = (from: string, memo: string, memo_type: string, amount = '25') => ({
  ...{ to: 'EX', from, amount, asset_type: 'native' },
  transaction: { memo, memo_type },
})
test('thirty specks from a stranger don’t change what an exchange reads', () => {
  const real = Array.from({ length: 12 }, (_, i) => paid(`R${i}`, String(1_000 + i), 'text'))
  const specks = Array.from({ length: 30 }, () => paid('S', '7', 'id', '0.0000001'))
  const loud = Array.from({ length: 30 }, () => paid('L', '7', 'id'))
  assert.equal(kindIn([...specks, ...loud, ...real], 'EX'), 'text')
  assert.equal(kindIn([...specks, ...real.slice(0, 3)], 'EX'), 'more')
  // A few of a thief's own addresses can make it unsure, never the other way round.
  const thief = Array.from({ length: 5 }, (_, i) => paid(`T${i}`, '7', 'id'))
  assert.equal(kindIn([...thief, ...real], 'EX'), undefined)
  const own = Array.from({ length: 40 }, (_, i) => ({
    ...paid(`O${i}`, '7', 'id'),
    ...{ asset_type: 'credit_alphanum4', asset_code: 'JUNK', asset_issuer: 'THIEF' },
  }))
  assert.equal(kindIn([...own, ...real], 'EX'), 'text')
})
test('a day of fakes doesn’t turn what an exchange reads', () => {
  assert.equal(agreed(['text', 'id', 'id', 'id']), 'id')
  assert.equal(agreed(['more', 'id', 'id', 'id']), 'id')
  assert.equal(agreed(['text', 'text', 'id', 'id']), undefined)
  // An address too new to tell.
  assert.equal(agreed(['id']), undefined)
})

test('what a list’s words mean for a payment', () => {
  const say = (name: string, ...tags: string[]) => meaning(name, new Set(tags))
  assert.deepEqual(say('Binance Deposits', 'exchange', 'memo-required'), {
    name: 'Binance Deposits',
    memo: 'must',
  })
  assert.equal(say('Coinbase Withdrawals', 'exchange')?.stop, 'sends')
  assert.equal(say('Coinbase', 'exchange', 'custodian')?.stop, 'sends')
  assert.equal(say('ChangeNow', 'exchange')?.memo, 'ask')
  assert.equal(say('Gate.io', 'exchange', 'unsafe')?.stop, 'retired')
  assert.equal(say('Fake', 'malicious', 'memo-required')?.stop, 'fraud')
  assert.deepEqual(say('Circle', 'anchor', 'issuer'), { name: 'Circle' })
  assert.match(nearby('GA'), /^[0-9a-f]{2}$/)
})
