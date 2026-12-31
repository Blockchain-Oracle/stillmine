import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Action, Trade } from '../flow/action.ts'
import { holdings, pooled, worth } from './holdings.ts'
import type { Home } from './home.ts'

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

test('closing a trade leaves every dollar in the wallet free, and opening one doesn’t', () => {
  const USDC = 'USDC:G'
  const home = {
    coins: [
      { id: USDC, code: 'USDC', amount: '20.0000000' },
      { id: 'native', code: 'XLM', amount: '50.0000000' },
    ],
    prices: {},
    oldKey: true,
  } as unknown as Home
  const of = (what: Partial<Trade>) => {
    const trade = {
      kind: 'trade',
      by: 'blend',
      on: 'XLM',
      long: true,
      coin: { id: USDC, code: 'USDC' },
      ...what,
    }
    const action = { state: 'waiting', since: 0, what: trade } as unknown as Action
    return holdings(home, [action]).map((h) => [h.free, h.going])
  }
  const [dollars, lumens] = [200_000_000n, 500_000_000n]
  // $100 comes back, and the $20 that's there can still be paid with.
  const closing = { does: 'close', amount: '1000000000' } as const
  assert.deepEqual(of(closing), [
    [dollars, 0n],
    [lumens, 0n],
  ])
  // Lent for that one step, so it can't be paid with, and it isn't being sent anywhere either.
  assert.deepEqual(of({ ...closing, brings: '50000000' }), [
    [150_000_000n, 0n],
    [lumens, 0n],
  ])
  assert.deepEqual(of({ ...closing, long: false, brings: '70000000' }), [
    [dollars, 0n],
    [430_000_000n, 0n],
  ])
  assert.deepEqual(of({ does: 'open', amount: '150000000' }), [
    [50_000_000n, 150_000_000n],
    [lumens, 0n],
  ])
})
