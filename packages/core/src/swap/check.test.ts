import assert from 'node:assert/strict'
import { test } from 'node:test'
import { atLeast, atMost, loses, sample, tells } from './check.ts'

test('the least is never below what the screen promises, and never nothing', () => {
  assert.equal(atLeast(408_896_876n, 100), 404_807_908n)
  assert.equal(atLeast(10_000n, 50), 9_950n)
  // 0.99 of one unit is still one unit.
  assert.equal(atLeast(1n, 300), 1n)
  assert.equal(atLeast(0n, 100), 1n)
  for (const gets of [3n, 101n, 9_999n, 123_456_789n])
    for (const moves of [50, 100, 300])
      assert.ok(atLeast(gets, moves) * 10_000n >= gets * BigInt(10_000 - moves), `${gets} ${moves}`)
})

test('the most is never above what the screen promises, and never below what it costs', () => {
  assert.equal(atMost(100_000_000n, 100), 101_000_000n)
  assert.equal(atMost(1n, 300), 1n)
  for (const costs of [3n, 101n, 9_999n, 123_456_789n])
    for (const moves of [50, 100, 300]) {
      const most = atMost(costs, moves)
      assert.ok(most >= costs && most * 10_000n <= costs * BigInt(10_000 + moves), `${costs} ${moves}`)
    }
})

test('a big swap that moves the price is told by a hundredth of the same swap', () => {
  const small = { gives: 100n * 10_000n, gets: 40n * 10_000n }
  assert.equal(loses({ gives: 10_000n * 10_000n, gets: 4_000n * 10_000n, small }), 0)
  const lost = loses({ gives: 10_000n * 10_000n, gets: 3_600n * 10_000n, small })
  assert.ok(Math.abs(lost - 0.1) < 1e-9)
  assert.deepEqual([tells(0.02), tells(0.031), tells(lost + 1e-9)], [undefined, 'says', 'asks'])
})

test('a bad price is told by the market too, even when it’s the same for everyone', () => {
  const fair = { gives: 1_000_0000000n, gets: 115_0000000n, worth: { give: 0.115, get: 1 } }
  assert.ok(loses(fair) < 1e-9)
  assert.ok(loses({ ...fair, gets: 57_5000000n }) > 0.49)
  // Better than the market is no loss.
  assert.equal(loses({ ...fair, gets: 200_0000000n }), 0)
})

test('too little to tell says nothing', () => {
  assert.equal(sample(50_000n), undefined)
  assert.equal(sample(1_0000000n), 100_000n)
  assert.equal(loses({ gives: 1_0000000n, gets: 5n, small: { gives: 100_000n, gets: 1n } }), 0)
  assert.equal(loses({ gives: 0n, gets: 0n }), 0)
})

test('a price that’s only bad beside Stellar’s own market is told by that', () => {
  const swap = { gives: 1_000_0000000n, gets: 60_0000000n, small: { gives: 10_0000000n, gets: 6000000n } }
  assert.equal(loses(swap), 0)
  assert.ok(Math.abs(loses({ ...swap, there: 100_0000000n }) - 0.4) < 1e-9)
  assert.equal(loses({ ...swap, there: 50_0000000n }), 0)
})
