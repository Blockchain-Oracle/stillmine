import { USDC } from '@stillmine/core/config'
import type { Held } from '@stillmine/core/read/holdings'
import { expect, test } from 'vitest'
import { readEarn, writeEarn } from '../earn/draft.ts'
import { pick, readSwap, writeSwap } from './draft.ts'
import { pickSide, type Sides, turnSides } from './sides.ts'

const dollars = USDC.testnet
const sides: Sides = { give: { coin: 'native', at: 'stellar' }, get: { coin: dollars, at: 'stellar' } }

test('choosing the other coin turns the swap round and clears the old amount', () => {
  writeSwap('pick', { give: 'native', into: dollars, amount: '50' })
  pick('pick', 'give', dollars, { give: 'native', into: { id: dollars, code: 'USDC', name: 'USDC' } })
  expect(readSwap('pick')).toMatchObject({ give: dollars, into: 'native', amount: '' })
})

test('receiving the coin being given turns it round only when the wallet can give the other one', () => {
  const now = { give: 'native', into: { id: dollars, code: 'USDC', name: 'USDC', held: {} as Held } }
  writeSwap('held', { amount: '5' })
  pick('held', 'into', 'native', now)
  expect(readSwap('held')).toMatchObject({ give: dollars, into: 'native', amount: '' })
  writeSwap('new', { amount: '5' })
  pick('new', 'into', 'native', { ...now, into: { ...now.into, held: undefined } })
  expect(readSwap('new')).toMatchObject({ into: 'native', amount: '5' })
  expect(readSwap('new').give).toBeUndefined()
})

test('changing just the coin received keeps the amount being given', () => {
  writeSwap('amount', { amount: '12.5' })
  pickSide('amount', 'get', { at: 'stellar', coin: 'another' }, sides, dollars)
  expect(readSwap('amount')).toMatchObject({ give: 'native', into: 'another', amount: '12.5' })
})

test('dollars on another network always face dollars in this wallet', () => {
  writeSwap('bridge', { amount: '500', of: 'old-payment' })
  pickSide('bridge', 'get', { at: 'base', coin: dollars }, sides, dollars)
  expect(readSwap('bridge')).toMatchObject({ intoAt: 'base', giveAt: undefined, amount: '', of: undefined })
})

test('picking another foreign network cannot leave both sides away from Stellar', () => {
  const away: Sides = { give: { coin: dollars, at: 'base' }, get: { coin: dollars, at: 'stellar' } }
  pickSide('two', 'get', { coin: dollars, at: 'solana' }, away, dollars)
  expect(readSwap('two')).toMatchObject({ giveAt: undefined, intoAt: 'solana' })
})

test('turning a bridge round keeps the local coin choices and drops the retry', () => {
  writeSwap('turn', { give: 'native', into: 'another', amount: '9', of: 'old' })
  turnSides('turn', { give: { coin: dollars, at: 'base' }, get: { coin: dollars, at: 'stellar' } }, '8')
  expect(readSwap('turn')).toMatchObject({
    give: 'native',
    into: 'another',
    intoAt: 'base',
    giveAt: undefined,
    amount: '8',
    of: undefined,
  })
})

test('a destination from an incompatible network is cleared before the next bridge', () => {
  writeSwap('address', { to: '0x1111111111111111111111111111111111111111' })
  pickSide('address', 'get', { at: 'solana', coin: dollars }, sides, dollars)
  expect(readSwap('address').to).toBeUndefined()
})

test('starting to borrow never reuses the amount or all of a lending draft', () => {
  writeEarn('loan', { does: 'lend', amount: '500', all: true, of: 'old' })
  writeEarn('loan', { does: 'borrow' })
  expect(readEarn('loan')).toEqual({ does: 'borrow', amount: '' })
  writeEarn('loan', { amount: '3' })
  expect(readEarn('loan')).toEqual({ does: 'borrow', amount: '3' })
})
