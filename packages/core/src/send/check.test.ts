import assert from 'node:assert/strict'
import { test } from 'node:test'
import { TIME } from '../config/index.ts'
import type { Action } from '../flow/action.ts'
import { checkTyped, cleanAmount, sentLately } from './check.ts'

test('an amount never grows or shrinks because of how it was written', () => {
  const typed = {
    '12.5': '12.5',
    '12,5': '12.5',
    '12.5,': '12.5',
    '1.2.3': '1.2',
    '1 000': '1000',
    '.5': '.5',
  }
  for (const [text, want] of Object.entries(typed)) assert.equal(cleanAmount(text), want)
  const pasted = {
    '1,234.5': '1234.5',
    '1.234,5': '1234.5',
    '1,234,567': '1234567',
    '1.234.567,89 XLM': '1234567.89',
    '12,5': '12.5',
  }
  for (const [text, want] of Object.entries(pasted)) assert.equal(cleanAmount(text, true), want)
})

const ME = 'GCVCY5KIXQ5DEZPWDNM3TJB3E46XVRXIFW5PBG7BJBGAKSY6ON7IJWQM'
const ANA = 'GCGS5Z5IKLO6RE34PMBZI5KB56FLPTQOAQZ4JX7V4KIAKWGTE57HT5AX'

test('money already leaving isn’t blamed on what must stay', () => {
  const coin = { id: 'usdc', units: 100_0000000n, free: 80_0000000n, leaving: 20_0000000n }
  const ask = (amount: string) => checkTyped({ to: ANA, from: ME, amount, coin })
  assert.equal(ask('80'), undefined)
  assert.equal(ask('100'), 'on-its-way')
  assert.equal(ask('101'), 'too-much')
  assert.equal(checkTyped({ to: ANA, from: ME, amount: '99', coin: { ...coin, leaving: 0n } }), 'kept-back')
})

test('the same payment asks first, and says if the first one is still going', () => {
  const what = { kind: 'send', coin: { id: 'native', code: 'XLM' }, amount: '10', to: ANA } as const
  const a = (state: Action['state'], at: number) => ({ state, at, what }) as Action
  assert.deepEqual(sentLately(what, [a('waiting', 5)], [], TIME.same * 9), { at: 5, running: true })
  assert.deepEqual(sentLately(what, [a('done', 5)], [], 10), { at: 5, running: false })
  assert.equal(sentLately(what, [a('done', 5)], [], TIME.same * 9), undefined)
  assert.equal(sentLately(what, [a('failed', 5)], [], 10), undefined)
})
