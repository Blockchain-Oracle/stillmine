import assert from 'node:assert/strict'
import { test } from 'node:test'
import { plain } from './coins.ts'

test('what a coin calls itself is only ever a short word', () => {
  assert.equal(plain('USDC'), 'USDC')
  assert.equal(plain('XLM-USDC LP'), 'XLM-USDC LP')
  // Marks that turn a line round, line breaks and markup are taken out.
  assert.equal(plain('\u202eCDSU\n<b>'), 'CDSUb')
  assert.equal(plain('a'.repeat(400)).length, 24)
  assert.equal(plain(12n), '')
  assert.equal(plain(undefined), '')
})
