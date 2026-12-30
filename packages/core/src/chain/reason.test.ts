import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { whyRefused } from './reason.ts'
import type { Refused } from './send.ts'

const said = (code: number, by = 'COIN') => ({ code, by, detail: '' }) as Refused

test('a coin whose maker approves each address says so, but only on the way to an exchange', () => {
  assert.deepEqual(whyRefused(said(11), 'GUARD', ['COIN'], 'helper'), { code: 'each-holder', detail: '' })
  assert.deepEqual(whyRefused(said(11), 'GUARD', ['COIN']), { code: 'blocked', detail: '' })
})

test('only a coin of theirs may give its reasons, and only their guard can say it was paid', () => {
  assert.deepEqual(whyRefused(said(11, 'OTHER'), 'GUARD', ['COIN'], 'helper'), { code: 'other', detail: '' })
  assert.equal(whyRefused(said(1, 'GUARD'), 'GUARD', ['COIN']), 'already')
  assert.deepEqual(whyRefused(said(1, 'OTHER'), 'GUARD', ['COIN']), { code: 'other', detail: '' })
})

test('a swap says whether the price moved or there’s no way, and a coin still speaks for itself', () => {
  const code = (e: Refused) => {
    const why = whyRefused(e, 'GUARD', ['COIN'], 'exchange')
    return why === 'already' ? why : why.code
  }
  // The exchange's own least, and the guard's.
  assert.equal(code(said(2006, 'EXCHANGE')), 'price-moved')
  assert.equal(code(said(2020, 'EXCHANGE')), 'price-moved')
  assert.equal(code(said(6, 'GUARD')), 'price-moved')
  // A pool that's empty, stopped or gone, and a way so long that Stellar gives up.
  for (const n of [206, 301, 2121]) assert.equal(code(said(n, 'POOL')), 'no-route')
  assert.equal(code({ detail: 'HostError: Error(Budget, ExceededLimit)' } as Refused), 'no-route')
  assert.equal(code(said(10)), 'too-little')
  assert.equal(code(said(1, 'GUARD')), 'already')
})

test('only Stellar’s own words count, not what a contract wrote in its log', () => {
  const e = (detail: string) => whyRefused({ detail } as Refused, 'GUARD', ['COIN'], 'exchange')
  assert.equal(e('HostError: Error(Auth, ExistingValue)\n\nEvent log'), 'already')
  const written = e('HostError: Error(WasmVm, InvalidAction)\n\ndata:"Error(Auth, ExistingValue)"')
  assert.equal(written !== 'already' && written.code, 'other')
})
