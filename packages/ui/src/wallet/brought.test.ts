import type { Kept } from '@stillmine/core/wallet'
import { expect, test } from 'vitest'
import { together } from './brought.ts'

const wallet = (owner: string) => ({ network: 'testnet', owner }) as Kept['wallets'][number]
const old: Kept = {
  wallets: [wallet('GA'), wallet('GB')],
  current: 'testnet GA',
  people: [{ network: 'testnet', name: 'Ada', address: 'GX', at: 1 }],
  used: 1,
}

test('an address that has no wallet yet takes all of it', () => {
  expect(together(undefined, old)).toBe(old)
  expect(together({ wallets: [], used: 2 }, old)).toBe(old)
})

test('no wallet is lost, and the one on screen stays', () => {
  const here: Kept = {
    wallets: [wallet('GC'), wallet('GA')],
    current: 'testnet GC',
    people: [{ network: 'testnet', name: 'My Ada', address: 'GX', at: 2 }],
    used: 2,
  }
  const both = together(here, old)
  expect(both.wallets.map((w) => w.owner)).toEqual(['GC', 'GA', 'GB'])
  expect(both.current).toBe('testnet GC')
  expect(both.people?.map((p) => p.name)).toEqual(['My Ada'])
})

test('a wallet that was being made there is carried on', () => {
  const making = { passkey: 'p', key: 'k' } as Kept['making']
  expect(together({ wallets: [wallet('GC')], used: 2 }, { ...old, making }).making).toBe(making)
})
