import { act, renderHook } from '@testing-library/react'
import { beforeEach, expect, test } from 'vitest'
import { TO } from '../test/addresses.ts'
import {
  closeAll,
  closeAsk,
  closeLink,
  openAsk,
  openLink,
  putOff,
  saw,
  useAsked,
  useLink,
  useMore,
  wipe,
} from './link.ts'

const take = (text: string) => ({ kind: 'take', network: 'testnet', text }) as const
const ask = { kind: 'ask', ask: { to: TO, amount: '5' } } as const
const money = { address: TO, by: TO, coin: { id: 'native', code: 'XLM' }, until: 100, amount: '5' }
const hooks = () => renderHook(() => ({ asked: useAsked(), more: useMore(), device: useLink() }))

beforeEach(() => {
  closeAll()
  closeLink()
})

test('opening another money link never loses the first one', () => {
  const h = hooks()
  act(() => {
    openAsk(take('first'))
    openAsk(take('second'))
  })
  expect(h.result.current.asked?.link).toEqual(take('second'))
  expect(h.result.current.more).toBe(1)
  act(closeAsk)
  expect(h.result.current.asked?.link).toEqual(take('first'))
})

test('opening the same link twice keeps what Stellar already said about its money', () => {
  const h = hooks()
  act(() => {
    openAsk(take('same'))
    saw('same', { ...money, state: 'open' })
    openAsk(take('same'))
  })
  expect(h.result.current.more).toBe(0)
  expect(h.result.current.asked?.held).toEqual({ ...money, state: 'open' })
})

test('only the latest request to pay waits beside the money links', () => {
  const h = hooks()
  act(() => {
    openAsk(take('money'))
    openAsk(ask)
    openAsk({ ...ask, ask: { ...ask.ask, amount: '9' } })
  })
  expect(h.result.current.more).toBe(1)
  expect(h.result.current.asked?.link).toMatchObject({ kind: 'ask', ask: { amount: '9' } })
  act(closeAsk)
  expect(h.result.current.asked?.link).toEqual(take('money'))
})

test('putting a money link aside leaves it on Home and gives the next one its turn', () => {
  const h = hooks()
  act(() => {
    openAsk(take('first'))
    openAsk(take('second'))
    putOff()
  })
  expect(h.result.current.asked?.link).toEqual(take('first'))
  expect(h.result.current.more).toBe(1)
  expect(JSON.parse(localStorage.getItem('stillmine-asked') ?? '[]')).toHaveLength(2)
})

test('a link that was taken says so on its open page and never waits after a reload', () => {
  const h = hooks()
  act(() => {
    openAsk(take('taken'))
    saw('taken', { ...money, state: 'taken' })
  })
  expect(h.result.current.asked?.spent).toBe(true)
  expect(localStorage.getItem('stillmine-asked')).toBeNull()
})

test('emptying a link clears its secret from the address bar while leaving its receipt in sight', () => {
  window.history.replaceState(null, '', '/app#take=test.secret')
  const h = hooks()
  act(() => {
    openAsk(take('take=test.secret'))
    wipe('take=test.secret')
  })
  expect(window.location.hash).toBe('')
  expect(h.result.current.asked?.spent).toBe(true)
  expect(localStorage.getItem('stillmine-asked')).toBeNull()
})

test('a device link closes without disturbing money which is waiting', () => {
  const h = hooks()
  act(() => {
    openAsk(take('money'))
    openLink('https://example.com/app#add=code')
  })
  expect(h.result.current.device).toBe('code')
  act(closeLink)
  expect(h.result.current.device).toBeUndefined()
  expect(h.result.current.asked?.link).toEqual(take('money'))
})
