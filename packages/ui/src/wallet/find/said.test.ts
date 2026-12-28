import { i18n } from '@lingui/core'
import { expect, test } from 'vitest'
import { TO } from '../../test/addresses.ts'
import { isSecret, said } from './said.ts'

const coins = [
  { id: 'native', code: 'XLM', name: 'Stellar Lumens' },
  { id: 'dollars', code: 'USDC', name: 'USD Coin' },
]

test('search understands a payment to an address without saving that address as a person', () => {
  expect(said(`pay ${TO.toLowerCase()} 5 XLM`, [], coins)).toEqual({
    who: [TO],
    does: 'pay',
    amount: '5',
    coin: 'native',
  })
})

test('direction marks copied with an amount cannot change the payment search reads', () => {
  expect(said(`send ${TO} \u20665\u2069 XLM`, [], coins)).toEqual({
    who: [TO],
    does: 'pay',
    amount: '5',
    coin: 'native',
  })
})

test('search understands English commands while the wallet is in another language', () => {
  i18n.loadAndActivate({ locale: 'fr', messages: {} })
  try {
    expect(said('swap 5 XLM into USDC', [], coins)).toEqual({
      who: [],
      does: 'swap',
      amount: '5',
      coin: 'native',
      into: 'dollars',
    })
  } finally {
    i18n.activate('en')
  }
})

test('a backup pasted into search is recognised before any lookup can be made', () => {
  expect(isSecret(Array(24).fill('word').join(' '))).toBe(true)
  expect(isSecret(`s${'a'.repeat(45)}`)).toBe(true)
  expect(isSecret(`pay ${TO} 5`)).toBe(false)
})
