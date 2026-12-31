import type { Action, Trade } from '@stillmine/core/flow'
import type { Waiting } from '@stillmine/core/trade/read'
import { expect, test } from 'vitest'
import { orderOf } from './fills.ts'

const what = { kind: 'trade', does: 'close', by: 'zenex', on: 'XLM', long: true } as Trade
const sent: Pick<Action, 'what' | 'end'> = { what, end: { block: 1_000 } }
const order = (id: string, until: number, more?: Partial<Waiting>): Waiting => ({
  ...{ id, does: 'close', long: true, put: 0n, size: 1n, until, since: 0 },
  ...more,
})

test('closing again follows the new order, and never the old one that nobody took', () => {
  const [old, fresh] = [order('old', 990), order('new', 1_036)]
  expect(orderOf(sent, [old, fresh])?.id).toBe('new')
  expect(orderOf(sent, [fresh, old])?.id).toBe('new')
  // The new one is filled and gone. The old one still lies there, and says nothing about it.
  expect(orderOf(sent, [old])).toBeUndefined()
})

test('an order the other way, or for something else, isn’t theirs', () => {
  expect(orderOf(sent, [order('short', 1_036, { long: false })])).toBeUndefined()
  expect(orderOf(sent, [order('more', 1_036, { does: 'add' })])).toBeUndefined()
  expect(orderOf(sent, undefined)).toBeUndefined()
})
