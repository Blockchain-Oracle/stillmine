import assert from 'node:assert/strict'
import { test } from 'node:test'
import { arrivals, cameSince, newerHistory, withReceived } from './arrivals.ts'
import type { Home } from './home.ts'
import type { Row } from './rows.ts'

const row = (hash: string, amount: string, kind: Row['kind'] = 'received'): Row => ({
  id: hash,
  hash,
  at: 1_000,
  kind,
  coin: { id: 'native', code: 'XLM' },
  amount,
  who: 'GA',
})
const home = (amount: string, rows: Row[] | undefined, block = 10): Home => ({
  address: 'GME',
  block,
  opened: true,
  coins: [{ id: 'native', code: 'XLM', amount }],
  oldKey: false,
  memo: false,
  things: 0,
  offered: '0',
  prices: {},
  ...(rows && { history: { rows } }),
})
const told = {
  type: 'received',
  network: 'testnet',
  owner: 'GME',
  coin: 'native',
  units: '250000000',
  from: 'GA',
  hash: 'b',
  block: 11,
} as const

test('Payments that came together land together, and only once', () => {
  const before = home('10', [row('a', '10')])
  const now = home('60.5', [row('c', '25.5'), row('b', '25'), row('x', '3', 'sent'), row('a', '10')], 12)
  const [one, ...more] = arrivals(before, now)
  assert.equal(more.length, 0)
  assert.deepEqual([one?.amount, one?.hashes], ['50.5', ['c', 'b']])
  assert.deepEqual(arrivals(now, now), [])
})

test('What comes back from their own one-time address isn’t somebody paying them', () => {
  const [before, now] = [home('10', [row('a', '10')]), home('11.1', [row('b', '1.1'), row('a', '10')])]
  assert.equal(arrivals(before, now).length, 1)
  assert.deepEqual(arrivals(before, now, 0, new Set(['GA'])), [])
})

test('A history that couldn’t be read is never news', () => {
  assert.deepEqual(arrivals(home('10', undefined), home('10', [row('a', '10')])), [])
  assert.deepEqual(arrivals(undefined, home('10', [row('a', '10')])), [])
})

test('The live line and the next answer never count the same money twice', () => {
  const before = home('10', [row('a', '10')])
  const live = withReceived(before, told, 5_000)
  assert.equal(live.coins[0]?.amount, '35')
  assert.equal(withReceived(live, told, 5_000), live)
  // The balance is newer, the history still behind: the row stays, and isn't news again.
  const answer = home('35', [row('a', '10')], 12)
  const shown = { ...answer, history: newerHistory(live.history, answer.history, 6_000) }
  assert.deepEqual(
    shown.history?.rows.map((r) => r.hash),
    ['b', 'a'],
  )
  assert.deepEqual(arrivals(live, shown), [])
  // Then the history has it.
  const later = home('35', [row('b', '25'), row('a', '10')], 13)
  assert.equal(newerHistory(shown.history, later.history, 7_000)?.rows.length, 2)
  assert.deepEqual(arrivals(shown, later), [])
})

test('Money already in the balance only adds its row', () => {
  const late = withReceived(home('35', [row('a', '10')], 12), told, 5_000)
  assert.equal(late.coins[0]?.amount, '35')
  assert.equal(late.history?.rows.length, 2)
})

test('A balance read at the payment’s own block already counts it', () => {
  const same = withReceived(home('35', [row('a', '10')], told.block), told, 5_000)
  assert.equal(same.coins[0]?.amount, '35')
  assert.equal(same.history?.rows.length, 2)
})

test('What came since they asked is found again later, and nothing older or unproven is', () => {
  const at = (r: Row, landed?: number): Row => ({ ...r, ...(landed !== undefined && { landed }) })
  const rows = [
    at(row('new', '25'), 2_000),
    at(row('sent', '25', 'sent'), 2_000),
    { ...at(row('claimed', '25'), 2_000), unsure: true as const },
    at(row('unread', '25')),
    at({ ...row('mine', '25'), who: 'GHELPER' }, 2_000),
    at(row('old', '25'), 999),
  ]
  assert.deepEqual(
    cameSince(rows, 1_000, new Set(['GHELPER'])).map((r) => r.hash),
    ['new'],
  )
  assert.deepEqual(cameSince([], 0), [])
})

test('One transaction that pays in two parts is one payment, also once the history has it as two', () => {
  const part = (id: string, amount: string): Row => ({ ...row('split', amount), id, landed: 2_000 })
  const other: Row = { ...part('c', '3'), coin: { id: 'USDC:GA', code: 'USDC' } }
  assert.deepEqual(
    cameSince([part('a', '10'), part('b', '15.5'), other], 1_000).map((r) => [r.coin?.code, r.amount]),
    [
      ['XLM', '25.5'],
      ['USDC', '3'],
    ],
  )
})
