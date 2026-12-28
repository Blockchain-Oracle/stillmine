import assert from 'node:assert/strict'
import { test } from 'node:test'
import { showUnits } from '@stillmine/core/money'
import './numbers.ts'

test('the phone shows every digit of a Stellar amount without passing its fraction through a float', () => {
  assert.equal(showUnits(9_223_372_036_854_775_807n, 'en-US'), '922,337,203,685.4775807')
  assert.equal(showUnits(9_223_372_036_854_775_807n, 'fr-FR'), '922\u202f337\u202f203\u202f685,4775807')
})

test('a language with several plural forms keeps the right one for each amount', () => {
  const arabic = new Intl.PluralRules('ar')
  assert.deepEqual(
    [0, 1, 2, 3, 11, 100].map((n) => arabic.select(n)),
    ['zero', 'one', 'two', 'few', 'many', 'other'],
  )
})

test('coins listed on a phone remain separate choices in its language', () => {
  assert.equal(
    new Intl.ListFormat('en', { type: 'disjunction' }).format(['XLM', 'USDC', 'EURC']),
    'XLM, USDC, or EURC',
  )
  assert.equal(new Intl.ListFormat('fr', { type: 'disjunction' }).format(['XLM', 'USDC']), 'XLM ou USDC')
})
