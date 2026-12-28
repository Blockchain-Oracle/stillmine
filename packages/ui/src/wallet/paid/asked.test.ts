import { readLink } from '@stillmine/core/people/links'
import { expect, test } from 'vitest'
import { TO } from '../../test/addresses.ts'
import { inCode } from './asked.ts'

test('a short request keeps its exact amount and memo in the camera code', () => {
  const ask = { to: TO, amount: '12.0000001', memo: { kind: 'id', value: '123' }, note: 'Invoice' } as const
  expect(readLink(inCode(ask))).toMatchObject({ kind: 'ask', ask })
})

test('a long note is shortened by whole characters without changing the payment', () => {
  const ask = { to: TO, amount: '7.5', network: 'testnet', note: '界'.repeat(80) } as const
  const text = inCode(ask)
  expect(text.length).toBeLessThanOrEqual(331)
  const link = readLink(text)
  expect(link).toMatchObject({ kind: 'ask', ask: { to: TO, amount: '7.5', network: 'testnet' } })
  if (link?.kind !== 'ask') throw new Error('Unreadable request')
  expect(link.ask.note).toMatch(/^界+…$/u)
})

test('a note is dropped when the payment itself needs all the room in the code', () => {
  const ask = {
    to: TO,
    amount: '123456789.1234567',
    coin: USDC.testnet,
    network: 'testnet',
    memo: { kind: 'hash', value: 'a'.repeat(64) },
    note: '界'.repeat(80),
  } as const
  const link = readLink(inCode(ask))
  expect(link).toMatchObject({ kind: 'ask', ask: { to: TO, memo: ask.memo } })
  if (link?.kind !== 'ask') throw new Error('Unreadable request')
  expect(link.ask.note).toBeUndefined()
})

import { USDC } from '@stillmine/core/config'
