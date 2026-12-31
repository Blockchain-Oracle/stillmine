import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Action, Swap } from '../flow/index.ts'
import { activity, asFile, type Item, isTiny, joined } from './activity.ts'
import { choices, fits, type Look, monthOf, totals } from './find.ts'
import type { Row } from './rows.ts'

const NOW = new Date(2026, 11, 24, 15).getTime()
const DAY = 86_400_000
const row = (at: number, more: Partial<Row> = {}): Row => ({
  ...{ id: String(at), hash: `h${at}`, at, kind: 'received', coin: { id: 'native', code: 'XLM' } },
  ...{ amount: '5', who: 'FRIEND' },
  ...more,
})
const prices = { native: { usd: 0.12, day: 0 } }

test('today, yesterday, the days of the week, then months, with a year only when it’s another one', () => {
  const rows = [NOW - 60_000, NOW - DAY, NOW - 3 * DAY, NOW - 7 * DAY, NOW - 40 * DAY, NOW - 400 * DAY].map(
    (at) => row(at),
  )
  const { months } = activity([], rows, NOW)
  assert.deepEqual(
    months.map((m) => m.name),
    ['Today', 'Yesterday', 'Monday', 'December', 'November', 'November 2025'],
  )
})

test('taking a coin is one line, and an address that stays open keeps every line', () => {
  const at = (seconds: number, kind: Row['kind'], more: Partial<Row> = {}) =>
    row(NOW - seconds * 1_000, { kind, id: `${seconds}`, hash: `${seconds}`, ...more })
  const locked = at(10, 'protected', { again: true })
  const steps = [at(20, 'coin-added'), at(22, 'deposit'), at(25, 'security')]
  const before = at(60, 'received')
  const kinds = (rows: Row[], how: Parameters<typeof activity>[2] = NOW) =>
    activity([], rows, how).months.flatMap((m) =>
      m.items.map((i) => (i.from === 'stellar' ? i.row.kind : '')),
    )
  assert.deepEqual(kinds([at(5, 'swapped'), locked, ...steps, before]), ['swapped', 'coin-added', 'received'])
  // Stellar's deposit may have come before the address was opened.
  assert.deepEqual(kinds([locked, steps[0] as Row, steps[2] as Row, at(26, 'deposit')]), ['coin-added'])
  // Nobody locked it again, or it wasn't about a coin: that's news.
  assert.deepEqual(kinds([...steps, before]), ['coin-added', 'deposit', 'security', 'received'])
  assert.deepEqual(kinds([locked, steps[2] as Row]), ['protected', 'security'])
  assert.deepEqual(kinds([locked, ...steps, at(28, 'security')]).length, 5)
  assert.deepEqual(kinds([locked, at(900, 'coin-added'), at(901, 'security')]).length, 3)
  // Whoever looks for security finds all of it.
  const look = { now: NOW, only: (i: Item) => i.from === 'stellar' && i.row.kind !== 'swapped' }
  assert.deepEqual(kinds([locked, ...steps], look), ['protected', 'coin-added', 'deposit', 'security'])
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
  assert.equal(activity([], [crumb], { now: NOW, prices, known, only: fits({ kind: 'sent' }) }).tiny, 0)
  // Nobody knows its price, so nobody can say it's worth nothing.
  assert.equal(isTiny(row(NOW, { who: 'X', coin: { id: 'A:B', code: 'A' } }), prices, known), false)
})

const [XLM, USD] = [
  { id: 'native', code: 'XLM' },
  { id: 'USDC:C', code: 'USDC' },
]
/** How long before now each one was. */
const found = (actions: Action[], rows: Row[], look: Look, says?: Parameters<typeof fits>[1]) => {
  const a = activity(actions, rows, { now: NOW, only: fits(look, says) })
  return [...a.now, ...a.months.flatMap((m) => m.items)].map((i) => NOW - i.at)
}

test('found by kind, coin, person, month and words, and all of it has to fit', () => {
  const rows = [
    row(NOW - 1),
    row(NOW - 2, {
      kind: 'sent',
      coin: USD,
      amount: '1250.5',
      memo: { kind: 'text', value: 'Café, table 5' },
    }),
    row(NOW - 3, { kind: 'coin-added', amount: undefined }),
    row(NOW - 4, { kind: 'swapped' }),
    row(NOW - 40 * DAY, { who: 'OTHER', amount: '0.0005' }),
    // An app's address isn't a person, and neither is a link's own.
    row(NOW - 6, { kind: 'app' }),
    row(NOW - 7, { kind: 'sent', link: { until: 0, address: 'FRIEND', state: 'taken' } }),
  ]
  const ids = (look: Look) => found([], rows, look)
  assert.deepEqual(ids({ kind: 'received' }), [1, 40 * DAY])
  assert.deepEqual(ids({ kind: 'swaps' }), [4])
  assert.deepEqual(ids({ kind: 'security' }), [3, 6])
  assert.deepEqual(ids({ coin: 'USDC:C' }), [2])
  assert.deepEqual(ids({ who: 'FRIEND' }), [1, 2])
  assert.deepEqual(ids({ who: 'FRIEND', kind: 'sent' }), [2])
  assert.deepEqual(ids({ month: monthOf(NOW - 40 * DAY) }), [40 * DAY])
  assert.deepEqual(ids({ words: 'cafe TABLE' }), [2])
  assert.deepEqual(ids({ words: '1250' }), [2])
  assert.deepEqual(ids({ words: 'pizza' }), [])
  const says = (i: { at: number }) => [i.at === NOW - 1 ? 'Ana Lopes' : undefined]
  assert.deepEqual(found([], rows, { words: 'ana' }, says), [1])
  const has = choices(activity([], rows, NOW).months.flatMap((m) => m.items))
  assert.deepEqual(has.who, ['FRIEND', 'OTHER'])
  assert.deepEqual(has.kind, ['sent', 'received', 'swaps', 'security'])
  assert.deepEqual(has.month, ['2026-12', '2026-11'])
})

const what: Swap = {
  ...{ kind: 'swap', coin: XLM, amount: '1000000000', into: USD, moves: 100 },
  ...{ gets: '400000000', least: '396000000', route: '' },
}
const going = { id: 'a', at: NOW - 1, state: 'sending', what, job: {} } as Action
const failed = { ...going, id: 'b', at: NOW - 2, state: 'failed' } as Action
const swapped = row(NOW - 3, { kind: 'swapped', coin: USD, amount: '40', gave: { coin: XLM, amount: '100' } })

test('a swap is under Swaps, and on the pages of both coins', () => {
  const seen = (look: Look) => found([going, failed], [swapped], look)
  assert.deepEqual(seen({ kind: 'swaps' }), [1, 2, 3])
  assert.deepEqual(seen({ kind: 'sent' }), [])
  assert.deepEqual(seen({ coin: 'native' }), [1, 2, 3])
  assert.deepEqual(seen({ coin: 'USDC:C' }), [1, 2, 3])
  assert.deepEqual(seen({ coin: 'EURC:C' }), [])
})

test('what it comes to: only what really moved, and what came back wasn’t spent', () => {
  const sum = (actions: Action[], rows: Row[], coin?: string) => {
    const { now, months } = activity(actions, rows, NOW)
    const all = totals([...now, ...months.flatMap((m) => m.items)], coin)
    return all.map((s) => [s.coin.code, s.came, s.went])
  }
  // One that's on its way and one that failed moved nothing yet.
  assert.deepEqual(sum([going, failed], [swapped]), [
    ['USDC', 400000000n, 0n],
    ['XLM', 0n, 1000000000n],
  ])
  assert.deepEqual(sum([], [swapped], 'native'), [['XLM', 0n, 1000000000n]])
  const rows = [
    row(NOW - 1, { kind: 'back', amount: '30' }),
    row(NOW - 2, { kind: 'sent', amount: '30' }),
    row(NOW - 3, { kind: 'sent', amount: '12.5' }),
    row(NOW - 4, { amount: '7', unsure: true }),
    row(NOW - 5, { amount: '2' }),
    row(NOW - 6, { kind: 'offer', amount: '999' }),
  ]
  assert.deepEqual(sum([], rows), [['XLM', 20000000n, 125000000n]])
  const lent = row(NOW - 1, { kind: 'earn', does: 'lend', amount: '10' })
  const loan = row(NOW - 2, {
    kind: 'earn',
    does: 'borrow',
    coin: USD,
    amount: '4',
    gave: { coin: XLM, amount: '50' },
  })
  assert.deepEqual(sum([], [lent, loan]), [
    ['XLM', 0n, 600000000n],
    ['USDC', 40000000n, 0n],
  ])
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
