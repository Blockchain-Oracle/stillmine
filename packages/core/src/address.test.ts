import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isAddress } from './address.ts'

const GOOD = 'GDOLK63EHVEXVAY6TWZ7EHCEVORMTZ5WHCCACSCMX3MJVXBDVFUAZH72'

test('a real address passes, and one wrong letter anywhere does not', () => {
  assert.ok(isAddress(GOOD))
  for (let i = 1; i < GOOD.length; i++)
    assert.equal(
      isAddress(GOOD.slice(0, i) + (GOOD[i] === 'A' ? 'B' : 'A') + GOOD.slice(i + 1)),
      false,
      `letter ${i}`,
    )
})
