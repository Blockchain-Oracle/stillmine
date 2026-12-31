import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type Did, isRobot, resultsOf, soFar, sumsOf, type Trade } from './results.ts'

const USD = 'USDC'
const work = (list: Did[]) => resultsOf(list, (c) => c === USD)
const n = (units: number) => BigInt(Math.round(units * 1e7))
let count = 0
const buy = (at: number, coin: string, units: number, usd: number, fair = usd): Did => ({
  ...{ kind: 'swap', id: `b${++count}`, at, hash: 'h' },
  ...{ gave: { coin: USD, units: n(usd) }, got: { coin, units: n(units) } },
  worth: { gave: usd * 100, got: Math.round(fair * 100) },
})
const sell = (at: number, coin: string, units: number, usd: number, fair = usd): Did => ({
  ...{ kind: 'swap', id: `s${++count}`, at, hash: 'h' },
  ...{ gave: { coin, units: n(units) }, got: { coin: USD, units: n(usd) } },
  worth: { gave: Math.round(fair * 100), got: usd * 100 },
})

test('what was bought first is sold first', () => {
  const r = work([buy(1, 'BTC', 1, 100), buy(2, 'BTC', 1, 200), sell(3, 'BTC', 1.5, 300)])
  // The first cost 100 and brought 200. Of the second, half was sold for 100, and it cost 100.
  assert.equal(r.done.length, 1)
  const [one] = r.done as [Trade]
  assert.deepEqual(
    [one.put, one.won, one.opened, one.closed, one.from, one.to],
    [10_000, 10_000, 1, 3, 100, 200],
  )
  const [left] = r.open as [Trade]
  assert.deepEqual([r.open.length, left.put, left.won, left.left], [1, 20_000, 0, `${n(0.5)}`])
  assert.equal(soFar(left, 240), 2_000)
})
test('a coin for a coin is one sold and one bought', () => {
  const change: Did = {
    ...{ kind: 'swap', id: 'x', at: 2, hash: 'h' },
    ...{ gave: { coin: 'XLM', units: n(100) }, got: { coin: 'EURC', units: n(18) } },
    worth: { gave: 2_100, got: 2_090 },
  }
  const r = work([buy(1, 'XLM', 100, 20), change, sell(3, 'EURC', 18, 19)])
  assert.deepEqual(
    r.done.map((t) => [t.coin, t.won]),
    [
      ['XLM', 90],
      ['EURC', -200],
    ],
  )
})
test('a coin somebody was sent is no win', () => {
  assert.deepEqual(work([sell(5, 'AQUA', 1_000, 50)]), { done: [], open: [], sent: ['AQUA'] })
})
test('sending a coin away ends the trade at that price', () => {
  const gone: Did = { kind: 'sent', at: 2, coin: 'ETH', units: n(1), worth: 6_000 }
  const [t] = work([buy(1, 'ETH', 1, 100), gone]).done
  assert.deepEqual([t?.won, t?.closed], [-4_000, 2])
})
test('a price far better than the public one counts as the public one', () => {
  const won = (list: Did[]) => work(list).done[0]?.won
  assert.equal(won([buy(1, 'BTC', 1, 50, 100), sell(2, 'BTC', 1, 100)]), 0)
  assert.equal(won([buy(1, 'BTC', 1, 100), sell(2, 'BTC', 1, 500, 100)]), 0)
  // One percent is a good moment, and theirs.
  assert.equal(won([buy(1, 'BTC', 1, 99, 100), sell(2, 'BTC', 1, 100)]), 100)
})
test('under ten dollars nothing counts, and crumbs keep nothing open', () => {
  assert.deepEqual(work([buy(1, 'BTC', 1, 9), sell(2, 'BTC', 1, 20)]).done, [])
  const r = work([buy(1, 'BTC', 1, 100), sell(2, 'BTC', 0.995, 120)])
  assert.deepEqual([r.done.length, r.open.length], [1, 0])
})
test('a long that closed in parts is one trade', () => {
  const long: Did = {
    ...{ kind: 'perp', id: '7', coin: 'ETH', up: true, times: 5, put: 2_500, back: 3_100, hash: 'h' },
    ...{ opened: 1, closed: 9 },
  }
  assert.deepEqual(
    work([long]).done.map((t) => [t.won, t.times]),
    [[600, 5]],
  )
  assert.equal(work([{ ...long, closed: undefined }]).open.length, 1)
})
test('open losses count for the board, and open wins never', () => {
  const { done } = work([buy(1, 'BTC', 1, 100), sell(50, 'BTC', 1, 130)])
  assert.deepEqual(sumsOf(done, 0, [-1_000, 9_000]), { won: 2_000, well: 1, many: 1, holds: 49, put: 10_000 })
  assert.deepEqual([sumsOf(done, 51).won, sumsOf(done, 51).many], [0, 0])
})
test('somebody who trades with themselves is known', () => {
  const list = [0, 1, 2].flatMap((i) => [
    buy(i * 1_000 + 1, 'BTC', 1, 100),
    sell(i * 1_000 + 60, 'BTC', 1, 100),
  ])
  assert.equal(isRobot(work(list).done), true)
  assert.equal(isRobot(work(list.slice(0, 4)).done), false)
})

test('an open long or short stands at what it would bring now, and never loses more than went in', () => {
  const t = { ...{ id: 'a', coin: 'BTC', put: 2_000, won: 0, opened: 1, hash: 'h' }, kind: 'perp' as const }
  const [long, short] = [
    { ...t, up: true, times: 5, from: 100 },
    { ...t, up: false, times: 5, from: 100 },
  ]
  assert.deepEqual([soFar(long, 102), soFar(short, 102)], [200, -200])
  assert.deepEqual([soFar(long, 50), soFar(short, 200)], [-2_000, -2_000])
  assert.equal(soFar({ ...long, kind: 'round' }, 102), undefined)
  assert.equal(soFar(long, undefined), undefined)
})
