import assert from 'node:assert/strict'
import { test } from 'node:test'
import { brokenCode, siteCode } from './code.ts'

const code = `wc:${'ab'.repeat(32)}@2?relay-protocol=irn&symKey=${'cd'.repeat(32)}&expiryTimestamp=1`

test('a code is a code, with the space a paste brings along', () => {
  assert.equal(siteCode(code), code)
  assert.equal(siteCode(`  ${code}\n`), code)
})
test('one inside a link to some wallet is found', () => {
  assert.equal(siteCode(`https://wallet.example/wc?uri=${encodeURIComponent(code)}`), code)
  assert.equal(siteCode(`somewallet://wc?uri=${encodeURIComponent(code)}`), code)
})
test('nothing else is one', () => {
  for (const x of [
    '',
    'GABC',
    'https://example.com',
    `${code} and more`,
    'wc:zz@2?x',
    'https://x.y/?uri=hello',
  ])
    assert.equal(siteCode(x), undefined)
})
test('a broken one is told from something that was never one', () => {
  assert.equal(brokenCode(code.slice(0, 40)), true)
  assert.equal(brokenCode(code.replace('@2', '@1')), true)
  assert.equal(brokenCode(code), false)
  assert.equal(brokenCode('hello'), false)
})
