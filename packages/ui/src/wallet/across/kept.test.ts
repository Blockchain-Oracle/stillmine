import type { OurServer } from '@stillmine/core/server'
import { expect, test, vi } from 'vitest'
import { drop, type Kept, keep, kept, remind } from './kept.ts'

const one = (id: string): Kept => ({
  id,
  network: 'testnet',
  owner: 'G',
  guard: 'C',
  from: 'base',
  by: '0x1',
  units: '1000000',
  quick: false,
  hash: `hash-${id}`,
})

test('a transfer which left another wallet can be found again after reopening this one', () => {
  keep(one('a'))
  keep({ ...one('a'), hash: 'new' })
  keep(one('b'))
  expect(kept().map((k) => k.hash)).toEqual(['new', 'hash-b'])
  drop('a')
  expect(kept().map((k) => k.id)).toEqual(['b'])
  drop('b')
  expect(localStorage.getItem('stillmine-coming')).toBeNull()
})

test('only the newest twenty transfers are kept on this device', () => {
  for (let i = 0; i < 22; i++) keep(one(`${i}`))
  expect(kept().map((k) => k.id)).toEqual(Array.from({ length: 20 }, (_, i) => `${i + 2}`))
})

test.each(['{', '{}', 'null'])('broken stored transfers do not stop the wallet opening: %s', (text) => {
  localStorage.setItem('stillmine-coming', text)
  expect(kept()).toEqual([])
})

test('a server which forgot a transfer hears the original details again', async () => {
  keep(one('lost'))
  const announce = vi.fn()
  await remind({ comingAt: async () => undefined, announce } as unknown as OurServer)
  const { network, ...details } = one('lost')
  expect(announce).toHaveBeenCalledExactlyOnceWith(network, details)
})

test('finished transfers are forgotten and unanswered ones survive a lost connection', async () => {
  for (const id of ['here', 'gone', 'left', 'offline']) keep(one(id))
  const announce = vi.fn()
  await remind({
    comingAt: async (_network: string, id: string) => {
      if (id === 'offline') throw new Error('Offline')
      return { state: id }
    },
    announce,
  } as unknown as OurServer)
  expect(kept().map((k) => k.id)).toEqual(['left', 'offline'])
  expect(announce).not.toHaveBeenCalled()
})

test('refused device storage does not stop a transfer whose server already knows it', () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('Full')
  })
  expect(() => keep(one('a'))).not.toThrow()
})
