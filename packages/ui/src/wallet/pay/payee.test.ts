import type { Looked } from '@stillmine/core/people/look'
import { expect, test } from 'vitest'
import { CONTRACT, OWNER, TO } from '../../test/addresses.ts'
import { draftFor } from '../draft.ts'
import { aboutWho, giving, roundly } from './payee.ts'

const receiver = { opened: true, memo: false, coins: [] } as unknown as Looked
const item = { collection: CONTRACT, id: '1', number: '1', name: '1' }

test('a collectible cannot be sent to the wallet itself or to an exchange needing a memo', () => {
  expect(giving(draftFor(OWNER, { item }), OWNER, receiver)).toBeUndefined()
  expect(giving(draftFor(TO, { item }), OWNER, { ...receiver, memo: true })).toBeUndefined()
  expect(giving(draftFor(TO, { item }), OWNER, receiver)).toEqual({ kind: 'give', item, to: TO })
})

test('a receiver is checked before there is any amount to pay', () => {
  expect(aboutWho(draftFor(OWNER, {}), OWNER)).toBe('own-address')
  expect(aboutWho(draftFor('broken', {}), OWNER)).toBe('bad-address')
  expect(aboutWho(draftFor('', {}), OWNER)).toBeUndefined()
})

test('an unread receiver never gets a collectible approval', () => {
  expect(giving(draftFor(TO, { item }), OWNER)).toBeUndefined()
})

test('the small amount that travels with a link is never rounded below what it costs', () => {
  expect(roundly(100_000n)).toBe(100_000n)
  expect(roundly(100_001n)).toBe(200_000n)
  expect(roundly(1n)).toBe(100_000n)
})
