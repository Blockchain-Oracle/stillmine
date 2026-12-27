import assert from 'node:assert/strict'
import { test } from 'node:test'
import { markOf, newMarks } from './marks.ts'

test('a mark is the same every time on one phone, and nobody else can make it', () => {
  const [mine, yours] = [newMarks(), newMarks()]
  assert.notEqual(mine, yours)
  assert.match(markOf(mine, 'testnet', 'GA'), /^[0-9a-f]{32}$/)
  assert.equal(markOf(mine, 'testnet', 'GA'), markOf(mine, 'testnet', 'GA'))
  const all = [
    markOf(mine, 'testnet', 'GA'),
    markOf(mine, 'mainnet', 'GA'),
    markOf(mine, 'testnet', 'GB'),
    markOf(yours, 'testnet', 'GA'),
  ]
  assert.equal(new Set(all).size, 4)
})
