/** What must never be forgotten: a renewal somebody's wallet will need, and what we've promised to pay for. */
import assert from 'node:assert/strict'
import { after, test } from 'node:test'

process.env.DATA = ':memory:'
const { changes, close, papers, wallets } = await import('./store.ts')
after(close)

const paper = (hash: string, number: number, owner = 'G1') => ({
  network: 'testnet' as const,
  owner,
  hash,
  number: String(number),
  kind: 'renewal' as const,
  starts: number,
  until: number,
  envelope: hash,
})
const held = (owner = 'G1') => papers.waiting('testnet', owner).map((p) => p.hash)

test('new renewals live through a look at the account in the middle of a change', () => {
  papers.offer([paper('old', 11)])
  papers.settle('testnet', 'G1', { agreed: ['old'], at: 10n })
  papers.offer([paper('new', 21)])
  // Before the change, and then with the account open: it hasn't agreed to the new one yet.
  papers.settle('testnet', 'G1', { agreed: ['old'], at: 10n })
  assert.deepEqual(held(), ['old'])
  papers.settle('testnet', 'G1', { agreed: [], at: 15n })
  assert.deepEqual(held(), [])
  papers.settle('testnet', 'G1', { agreed: ['new'], at: 20n })
  assert.deepEqual(held(), ['new'])
})
test('one whose number has passed is over, even if the account still names it', () => {
  papers.settle('testnet', 'G1', { agreed: ['new'], at: 21n })
  assert.deepEqual(held(), [])
})
test('one the account hasn’t answered for is asked about again, and one it has isn’t', () => {
  papers.offer([paper('late', 31, 'G2')])
  assert.deepEqual(papers.undecided('testnet', 0), ['G2'])
  papers.settle('testnet', 'G2', { agreed: ['late'], at: 30n })
  assert.deepEqual(papers.undecided('testnet', 0), [])
})
test('changes are counted in money, for one wallet and for all of them', () => {
  const row = { network: 'testnet' as const, owner: 'G1', state: 'running' as const, made: Date.now() }
  changes.save({ ...row, id: 'a', guard: 'C1', most: 30 })
  changes.save({ ...row, id: 'b', guard: 'C1', most: 12 })
  changes.save({ ...row, id: 'c', guard: 'C2', most: 5 })
  changes.save({ ...row, id: 'd', guard: 'C1', most: 99, made: 1 })
  assert.deepEqual(changes.since('testnet', 'C1', 1_000), { each: 42, all: 47 })
  assert.deepEqual(changes.since('testnet', 'C3', 1_000), { each: 0, all: 47 })
})
test('each kind of thing we pay for is counted by itself', () => {
  for (const who of ['1.2.3.4', '1.2.3.5', 'coin 1.2.3.4', 'lock C1', 'renew G1', 'renew G1'])
    wallets.opened('testnet', who)
  assert.deepEqual(wallets.openedSince('testnet', '1.2.3.4', 0), { each: 1, all: 2 })
  assert.deepEqual(wallets.openedSince('testnet', 'coin 1.2.3.9', 0), { each: 0, all: 1 })
  assert.deepEqual(wallets.openedSince('testnet', 'renew G1', 0), { each: 2, all: 2 })
})
