import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { whyRefused } from './reason.ts'
import type { Refused } from './send.ts'

const said = (code: number, by = 'COIN') => ({ code, by, detail: '' }) as Refused

test('a coin whose maker approves each address says so, but only on the way to an exchange', () => {
  assert.deepEqual(whyRefused(said(11), 'GUARD', ['COIN'], true), { code: 'each-holder', detail: '' })
  assert.deepEqual(whyRefused(said(11), 'GUARD', ['COIN']), { code: 'blocked', detail: '' })
})

test('only a coin of theirs may give its reasons, and only their guard can say it was paid', () => {
  assert.deepEqual(whyRefused(said(11, 'OTHER'), 'GUARD', ['COIN'], true), { code: 'other', detail: '' })
  assert.equal(whyRefused(said(1, 'GUARD'), 'GUARD', ['COIN']), 'already')
  assert.deepEqual(whyRefused(said(1, 'OTHER'), 'GUARD', ['COIN']), { code: 'other', detail: '' })
})
