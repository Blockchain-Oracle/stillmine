import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Action } from '../flow/action.ts'
import { isBetween } from './mine.ts'
import { moveOf, readTo } from './moves.ts'

const done = (kind: string, block?: number) =>
  ({ what: { kind }, ...(block && { end: { block } }) }) as unknown as Action

test('between two lists: one knows that the money left, and the other not yet that it came', () => {
  const taken = [done('earn', 100)]
  assert.equal(isBetween(taken, { home: 99, earn: 100 }), true, 'missing from both')
  assert.equal(isBetween(taken, { home: 101, earn: 98 }), true, 'counted in both')
  assert.equal(isBetween(taken, { home: 100, earn: 103 }), false, 'both know')
  assert.equal(isBetween(taken, { home: 99, earn: 98 }), false, 'neither knows, so their sum is still right')
})

test('a bet is held against the bets and a trade against the trades', () => {
  const read = { home: 100, earn: 100, bet: 90, trade: 100 }
  assert.equal(isBetween([done('bet', 95)], read), true)
  assert.equal(isBetween([done('trade', 95)], read), false)
})

test('nothing is held back by a payment, by something still on its way, or by a list that was never read', () => {
  assert.equal(isBetween([done('pay', 100)], { home: 99, earn: 101 }), false)
  assert.equal(isBetween([done('earn')], { home: 99, earn: 101 }), false)
  assert.equal(isBetween([done('earn', 100)], { home: 99 }), false)
})

test('the record of what they moved is as new as its newest one, by the block in Stellar’s own number', () => {
  const step = String((61_234_567n << 32n) | (3n << 12n) | 1n)
  assert.equal(readTo({ list: [{ id: moveOf(step), at: 0, by: {} }] }), 61_234_567)
  assert.equal(readTo({ list: [] }), undefined)
  assert.equal(readTo(undefined), undefined)
})
