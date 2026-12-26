import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Action, Swap } from '../flow/index.ts'
import { activity, asFile, isTiny, joined } from './activity.ts'
import type { Row } from './rows.ts'

const NOW = new Date(2026, 11, 24, 15).getTime()
const DAY = 86_400_000
const row = (at: number, more: Partial<Row> = {}): Row => ({
  ...{ id: String(at), hash: `h${at}`, at, kind: 'received', coin: { id: 'native', code: 'XLM' } },
  ...{ amount: '5', who: 'FRIEND' },
  ...more,
})
const prices = { native: { usd: 0.12, day: 0 } }

test('today, yesterday, then months, with a year only when it’s another one', () => {
  const rows = [NOW - 60_000, NOW - DAY, NOW - 3 * DAY, NOW - 40 * DAY, NOW - 400 * DAY].map((at) => row(at))
  const { months } = activity([], rows, NOW)
  assert.deepEqual(
    months.map((m) => m.name),
    ['Today', 'Yesterday', 'December', 'November', 'November 2025'],
  )
})

test('a crumb from a stranger is counted, not listed', () => {
  const crumb = row(NOW - 1, { who: 'LOOKALIKE', amount: '0.0000001' })
  const fromFriend = row(NOW - 2, { amount: '0.0000001' })
  const known = new Set(['FRIEND'])
  const a = activity([], [crumb, fromFriend], { now: NOW, prices, known })
  assert.equal(a.tiny, 1)
  assert.deepEqual(
    a.months[0]?.items.map((i) => i.id),
    [fromFriend.id],
  )
  assert.equal(activity([], [crumb], { now: NOW, prices, known, filter: 'sent' }).tiny, 0)
  // Nobody knows its price, so nobody can say it's worth nothing.
  assert.equal(isTiny(row(NOW, { who: 'X', coin: { id: 'A:B', code: 'A' } }), prices, known), false)
})

test('filters and one coin’s own list', () => {
  const rows = [
    row(NOW - 1),
    row(NOW - 2, { kind: 'sent', coin: { id: 'USDC:C', code: 'USDC' } }),
    row(NOW - 3, { kind: 'coin-added', amount: undefined }),
    row(NOW - 4, { kind: 'swapped' }),
  ]
  const ids = (how: object) =>
    activity([], rows, { now: NOW, ...how }).months.flatMap((m) => m.items.map((i) => NOW - i.at))
  assert.deepEqual(ids({ filter: 'received' }), [1])
  assert.deepEqual(ids({ filter: 'sent' }), [2])
  assert.deepEqual(ids({ filter: 'swaps' }), [4])
  assert.deepEqual(ids({ filter: 'security' }), [3])
  assert.deepEqual(ids({ coin: 'USDC:C' }), [2])
})

test('a swap is under Swaps, and on the pages of both coins', () => {
  const [xlm, usd] = [
    { id: 'native', code: 'XLM' },
    { id: 'USDC:C', code: 'USDC' },
  ]
  const what: Swap = {
    ...{ kind: 'swap', coin: xlm, amount: '1000000000', into: usd, moves: 100 },
    ...{ gets: '400000000', least: '396000000', route: '' },
  }
  const going = { id: 'a', at: NOW - 1, state: 'sending', what, job: {} } as Action
  const failed = { ...going, id: 'b', at: NOW - 2, state: 'failed' } as Action
  const done = row(NOW - 3, { kind: 'swapped', coin: usd, amount: '40', gave: { coin: xlm, amount: '100' } })
  const seen = (how: object) => {
    const a = activity([going, failed], [done], { now: NOW, ...how })
    return [...a.now, ...a.months.flatMap((m) => m.items)].map((i) => NOW - i.at)
  }
  assert.deepEqual(seen({ filter: 'swaps' }), [1, 2, 3])
  assert.deepEqual(seen({ filter: 'sent' }), [])
  assert.deepEqual(seen({ coin: 'native' }), [1, 2, 3])
  assert.deepEqual(seen({ coin: 'USDC:C' }), [1, 2, 3])
  assert.deepEqual(seen({ coin: 'EURC:C' }), [])
})

test('what their own guard hands back isn’t money from someone', () => {
  const rows = [row(NOW - 1, { who: 'GUARD' }), row(NOW - 2)]
  const { months } = activity([], rows, { now: NOW, guard: 'GUARD' })
  assert.deepEqual(
    months.flatMap((m) => m.items.map((i) => NOW - i.at)),
    [2],
  )
})

test('in the file, a swap is what came and what went, so the amounts add up', () => {
  const gave = { coin: { id: 'native', code: 'XLM' }, amount: '100' }
  const text = asFile([
    row(NOW, { kind: 'swapped', coin: { id: 'USDC:C', code: 'USDC' }, amount: '40', gave }),
  ])
  assert.deepEqual(
    text
      .trim()
      .split('\r\n')
      .slice(1)
      .map((l) => l.split(',').slice(1, 4)),
    [
      ['swapped', '40', 'USDC'],
      ['swapped', '-100', 'XLM'],
    ],
  )
})

test('a file no spreadsheet runs', () => {
  const text = asFile([
    row(Date.UTC(2026, 0, 2), { kind: 'sent', memo: { kind: 'text', value: '=HYPERLINK("x")' }, who: 'A,B' }),
  ])
  const [, line] = text.split('\r\n')
  assert.equal(
    line,
    `2026-01-02T00:00:00.000Z,sent,-5,XLM,,"A,B","'=HYPERLINK(""x"")",h${Date.UTC(2026, 0, 2)}`,
  )
})

test('older pages stay when new money comes in on top', () => {
  const [a, b, c, d] = [4, 3, 2, 1].map((n) => row(NOW - n)) as [Row, Row, Row, Row]
  const read = joined(undefined, { rows: [c, b], more: 'x' })
  const older = { rows: [...read.rows, a], more: undefined }
  const now = joined(older, { rows: [d, c], more: 'x' })
  assert.deepEqual(now.rows, [d, c, b, a])
  // They had read to the very first one, and that stays true.
  assert.equal(now.more, undefined)
  const far = row(NOW)
  assert.deepEqual(joined(older, { rows: [far], more: 'y' }), { rows: [far], more: 'y' })
})
