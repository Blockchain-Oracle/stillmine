import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fromUnits, showAmount, toUnits } from './money.ts'

test('amounts keep every digit, up to the largest Stellar allows', () => {
  const most = '922337203685.4775807'
  assert.equal(toUnits(most), 2n ** 63n - 1n)
  assert.equal(fromUnits(toUnits(most)), most)
  assert.equal(showAmount(most, 'en'), '922,337,203,685.4775807')
  assert.equal(showAmount('1234.5', 'pt-BR'), '1.234,5')
  assert.equal(fromUnits(1n), '0.0000001')
  for (const wrong of ['', '.5', '1.', '-1', '1e7', '1.00000001', ' 1', '1,5'])
    assert.throws(() => toUnits(wrong))
})
