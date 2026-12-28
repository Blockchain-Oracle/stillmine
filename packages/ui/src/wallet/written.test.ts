import { act, renderHook } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { draftFor, memoIn, useDraft, writeDraft, writeLink, writeWho } from './draft.ts'
import { written } from './written.ts'

test('a draft belongs to one wallet and survives closing the page', () => {
  const first = written('draft', { amount: '', coin: 'native' })
  first.write('testnet', { amount: '12.5' })
  first.write('mainnet', { amount: '3', coin: 'dollars' })
  const reopened = written('draft', { amount: '', coin: 'native' })
  expect(reopened.read('testnet')).toEqual({ amount: '12.5', coin: 'native' })
  expect(reopened.read('mainnet')).toEqual({ amount: '3', coin: 'dollars' })
})

test('a draft too old to use is removed without touching another application', () => {
  const a = written('draft', { amount: '' })
  a.write('old', { amount: '8' })
  localStorage.setItem('draft-broken', '{')
  localStorage.setItem('elsewhere', 'keep')
  vi.mocked(Date.now).mockReturnValue(Date.now() + 600_000)
  const b = written('draft', { amount: '' })
  expect(b.read('old').amount).toBe('')
  expect(localStorage.getItem('draft-old')).toBeNull()
  expect(localStorage.getItem('draft-broken')).toBeNull()
  expect(localStorage.getItem('elsewhere')).toBe('keep')
})

test('clearing a draft clears the screen and what would return on a reload', () => {
  const d = written('draft', { amount: '' })
  const h = renderHook(() => d.useIt('one'))
  act(() => d.write('one', { amount: '42' }))
  expect(h.result.current.amount).toBe('42')
  act(() => d.write('one'))
  expect(h.result.current.amount).toBe('')
  expect(written('draft', { amount: '' }).read('one').amount).toBe('')
})

test('a wallet still opens a clean draft when the browser will not read storage', () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error('Blocked')
  })
  expect(written('draft', { amount: '' }).read('one')).toEqual({ amount: '' })
})

test('changing the receiver keeps the money and forgets every answer about the previous one', () => {
  writeDraft('who', { amount: '9', coin: 'dollars', memo: '123', fixed: true, said: { sure: true } })
  writeWho('who', 'another')
  const h = renderHook(() => useDraft('who'))
  expect(h.result.current).toMatchObject({
    amount: '9',
    coin: 'dollars',
    to: 'another',
    memo: '',
    said: {},
    fixed: undefined,
  })
})

test('a link cannot silently turn an amount of another coin into XLM', () => {
  writeDraft('link', { coin: 'unlisted', amount: '500' })
  writeLink('link', (coin) => coin === 'native')
  const h = renderHook(() => useDraft('link'))
  expect(h.result.current).toMatchObject({ coin: 'native', amount: '', to: '' })
  expect(h.result.current.link).toBeGreaterThan(0)
})

test.each(['take=test.money', Array(24).fill('word').join(' ')])(
  'a payment draft never saves sensitive text from the receiver field: %s',
  (typed) => {
    writeDraft('secret', { typed, amount: '2' })
    expect(JSON.parse(localStorage.getItem('stillmine-draft-secret') ?? '{}').draft).toMatchObject({
      typed: '',
      amount: '2',
    })
  },
)

test('a memo which cannot travel never survives a reload', () => {
  writeDraft('memo', { memo: 'a'.repeat(29) })
  expect(JSON.parse(localStorage.getItem('stillmine-draft-memo') ?? '{}').draft.memo).toBe('')
})

test('an exchange number is sent as a number and a hash keeps all its bytes', () => {
  expect(memoIn({ memo: '00123' }, 'id')).toEqual({ kind: 'id', value: '123' })
  expect(memoIn({ memo: 'a'.repeat(64), kind: 'hash' })).toEqual({ kind: 'hash', value: 'a'.repeat(64) })
  expect(memoIn({ memo: 'not a hash', kind: 'hash' })).toEqual({ kind: 'text', value: 'not a hash' })
})

test('a request from outside leaves the payment already being written alone', () => {
  writeDraft('own', { amount: '7' })
  expect(draftFor('other', { amount: '2' })).toMatchObject({
    to: 'other',
    typed: 'other',
    amount: '2',
    said: {},
  })
  expect(renderHook(() => useDraft('own')).result.current.amount).toBe('7')
})
