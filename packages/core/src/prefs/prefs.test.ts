import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type Rates, showMoney, withDefaults } from './index.ts'

const rates: Rates = {
  day: '2026-12-24',
  by: 'x',
  of: { NGN: 1403.1, JPY: 161.87, ARS: 1628.66, GBP: 0.78265 },
}
const plain = (t: string) => t.replace(/[\u00a0\u202f]/g, ' ')

test('money in their own currency, never more than there is', () => {
  assert.equal(showMoney(10, 'USD'), '$10.00')
  assert.equal(showMoney(10, 'NGN', rates), '₦14,031.00')
  assert.equal(showMoney(10, 'JPY', rates), '¥1,618')
  assert.equal(showMoney(1.999, 'USD'), '$1.99')
  assert.equal(showMoney(0.29, 'USD'), '$0.29')
  assert.equal(showMoney(999_999_999.99, 'USD'), '$999,999,999.99')
  assert.equal(showMoney(11_545_679_013.58, 'USD'), '$11.54B')
})
test('only dollars look like dollars', () => {
  assert.equal(plain(showMoney(1, 'ARS', rates)), 'ARS 1,628.66')
})
test('no rate means dollars, not a guess', () => {
  assert.equal(showMoney(10, 'KES', rates), '$10.00')
  assert.equal(showMoney(10, 'EUR'), '$10.00')
})
test('a setting from nowhere becomes the usual one', () => {
  assert.equal(withDefaults({ currency: 'XYZ' as never, lock: 5 }).currency, 'USD')
  assert.equal(withDefaults({ lock: 5 }).lock, 43_200_000)
})
