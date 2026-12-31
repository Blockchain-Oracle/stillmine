import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Account } from './index.ts'
import { accountQuery, poolQuery } from './query.ts'

const money = (address: string, block: number, amount: string): Account => ({
  address,
  block,
  opened: true,
  oldKey: false,
  things: 6,
  offered: '0',
  memo: false,
  coins: [{ id: 'native', code: 'XLM', amount }],
})

test('an older answer cannot put already spent money back on the balance', () => {
  const q = accountQuery('testnet', 'owner')
  const latest = money('owner', 12, '8.0000001')
  assert.equal(q.structuralSharing(latest, money('owner', 11, '10.0000000')), latest)
  assert.equal(
    (q.structuralSharing(latest, money('owner', 13, '7.0000000')) as Account).coins[0]?.amount,
    '7.0000000',
  )
})

test('another address never inherits the previous wallet’s balance just because its block is older', () => {
  const q = accountQuery('testnet', 'next')
  const next = money('next', 1, '1.0000000')
  assert.equal(q.structuralSharing(money('previous', 100, '9000.0000000'), next), next)
})

test('an old pool answer cannot erase a newly recorded debt', () => {
  const q = poolQuery('testnet', 'owner', 'guard')
  const latest = { block: 12, mine: { owed: { native: 25_0000000n } }, coins: [] }
  assert.equal(q.structuralSharing(latest, { block: 11, mine: { owed: {} }, coins: [] }), latest)
})
