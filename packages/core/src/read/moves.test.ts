import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { NETWORKS } from '../config/index.ts'
import { balanceLine, type Moves, moveOf, readMoves } from './moves.ts'

const real = globalThis.fetch
afterEach(() => {
  globalThis.fetch = real
})
const ME = 'GAE5GGUBFHV6BYYF7DFDA7LRKUDBMQX4YCOHPKM53BHYN2G2TMQE54DB'
const USD = 'USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5'
const [HOUR, FULL] = [3_600_000, 10_000_000n]
const now = Date.parse('2026-12-27T12:00:00Z')
const ago = (hours: number) => new Date(now - hours * HOUR).toISOString()
/** One step of the nth transaction. */
const step = (n: number, part = 1) => String((BigInt(n) << 12n) + BigInt(part))

test('money that went over a market isn’t counted twice', async () => {
  const effects = [
    { id: `${step(2)}-2`, type: 'trade', sold_amount: '10.0', sold_asset_type: 'native' },
    { id: `${step(2)}-1`, type: 'account_debited', amount: '10.0', asset_type: 'native' },
    { id: `${step(1)}-1`, type: 'account_created', starting_balance: '100.0' },
  ].map((e, i) => ({ ...e, bought_amount: '4.0', created_at: ago(i), paging_token: e.id }))
  globalThis.fetch = (async (link: string | URL | Request) =>
    Response.json({
      _embedded: { records: String(link).includes('/effects') ? effects : [] },
    })) as typeof fetch
  const { list, opened } = await readMoves(NETWORKS.testnet, ME)
  assert.equal(opened, true)
  assert.deepEqual(
    list.map((m) => [m.id, m.by]),
    [
      [moveOf(step(2)), { native: '-100000000' }],
      [moveOf(step(1)), { native: '1000000000' }],
    ],
  )
})

test('the line: payments and lending move it, a swap doesn’t, and only prices make a gain', () => {
  const moves: Moves = {
    since: now - 20 * HOUR,
    opened: true,
    list: [
      { id: '4', at: now - HOUR, by: { [USD]: String(-20n * FULL) }, within: 'CGUARD' },
      { id: '3', at: now - 2 * HOUR, by: { native: String(-100n * FULL), [USD]: String(50n * FULL) } },
      { id: '2', at: now - 3 * HOUR, by: { native: String(-300n * FULL) } },
      { id: '1', at: now - 20 * HOUR, by: { native: String(1_000n * FULL) } },
    ],
  }
  // 600 XLM and 30 dollars, after 20 of them were lent. XLM was at 0.40 until an hour ago, and is at 0.50.
  const line = balanceLine({
    ...{ span: '1D', now, moves },
    coins: [
      { id: 'native', units: 600n * FULL, each: 0.5 },
      { id: USD, units: 30n * FULL, each: 1 },
    ],
    charts: { native: [[now - 24 * HOUR, 0.4]] },
  })
  const at = (hours: number) => line.points.filter(([t]) => t <= now - hours * HOUR).at(-1)?.[1]
  assert.equal(line.points.at(-1)?.[1], 330)
  assert.equal(at(1), 600 * 0.4 + 30)
  assert.equal(at(1.5), 600 * 0.4 + 50)
  assert.equal(at(2.5), 700 * 0.4)
  assert.equal(at(4), 1_000 * 0.4)
  assert.equal(line.points[0]?.[1], 0)
  assert.equal(line.young, true)
  // 600 XLM went up a dime each. The swap was 10 dollars better than the market, and that's nobody's gain.
  assert.equal(Math.round(line.gained), 60)
})

test('Stellar’s deposit is in the history and never in the line', () => {
  const moves: Moves = {
    since: now - 20 * HOUR,
    opened: true,
    list: [
      { id: '3', at: now - HOUR, by: { native: '5000000' } },
      { id: '2', at: now - 2 * HOUR, by: { native: String(40n * FULL) } },
      { id: '1', at: now - 20 * HOUR, by: { native: String(5n * FULL) } },
    ],
  }
  // We put down 5 when it opened and half of one for a coin. A friend sent 40, and that's what there is to use.
  const line = balanceLine({
    ...{ span: '1D', now, moves },
    coins: [{ id: 'native', units: 40n * FULL, kept: 55_000_000n, each: 0.5 }],
    charts: { native: [[now - 24 * HOUR, 0.5]] },
  })
  const at = (hours: number) => line.points.filter(([t]) => t <= now - hours * HOUR).at(-1)?.[1]
  assert.equal(line.points.at(-1)?.[1], 20)
  assert.equal(at(3), 0)
  assert.equal(Math.round(line.gained), 0)
})

test('lending and borrowing don’t move the line, and what the pool added is a gain', () => {
  const moves: Moves = {
    list: [
      { id: '3', at: 80, by: { USDC: '500000000' }, within: 'G', does: 'borrow' },
      { id: '2', at: 50, by: { USDC: '-1000000000' }, within: 'G', does: 'lend' },
      { id: '1', at: 0, by: { USDC: '2000000000' }, who: 'A' },
    ],
    since: 0,
    opened: true,
  }
  const line = balanceLine({
    ...{ span: '1D', now: 100, moves, charts: {} },
    coins: [{ id: 'USDC', units: 1_500_000_000n, each: 1 }],
    // 100 lent and 50 owed. The loan cost nothing yet, and the pool added 10.
    there: { guard: 'G', units: { USDC: 600_000_000n } },
  })
  assert.equal(line.points.at(-1)?.[1], 210)
  assert.deepEqual(line.points[0], [0, 0])
  assert.equal(line.points.length, 3)
  assert.equal(line.points[1]?.[1], 200)
  assert.ok(Math.abs(line.gained - 10) < 1e-6)
})
