import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pooled, worth } from './holdings.ts'

test('what’s lent and put down counts, and what’s owed comes off', () => {
  const prices = { native: { usd: 0.1, day: 0 }, 'USDC:G': { usd: 1, day: 0 } }
  const there = pooled(
    {
      mine: {
        lent: { 'USDC:G': 1_000_000_000n, native: 0n },
        down: { native: 6_000_000_000n },
        owed: { 'USDC:G': 300_000_000n },
      },
      vaults: [{ id: 'pot', coin: 'USDC:G', mine: 50_000_000n }],
    },
    prices,
  )
  assert.deepEqual(
    there.map((p) => [p.as, p.code, p.usd]),
    [
      ['lent', 'USDC', 100],
      ['lent', 'USDC', 5],
      ['down', 'XLM', 60],
      ['owed', 'USDC', -30],
    ],
  )
  assert.equal(worth(there), 135)
  // Without a price for XLM, nobody can say.
  assert.equal(worth(pooled({ mine: { lent: {}, down: { native: 1n }, owed: {} } }, {})), undefined)
})
