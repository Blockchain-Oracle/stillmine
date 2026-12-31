import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EARN } from '../config/index.ts'
import type { Earn } from '../flow/action.ts'
import {
  after,
  badPrice,
  covers,
  hasAny,
  isClose,
  type Kept,
  type Market,
  type PoolNow,
  rewardIds,
  type Sides,
} from './check.ts'
import {
  allOwed,
  canFree,
  endsSale,
  freeDown,
  leastDown,
  lentOf,
  loanStops,
  mostOwed,
  owedOf,
  rates,
  soldAt,
  untilNow,
} from './sums.ts'

const ONE = 10_000_000n
const pool = (p: Partial<Kept['data']> = {}): Kept => ({
  config: {
    ...{ c_factor: 9_500_000, l_factor: 9_500_000, max_util: 9_500_000, util: 8_000_000, enabled: true },
    ...{ r_base: 100_000, r_one: 400_000, r_two: 2_000_000, r_three: 7_500_000, reactivity: 200 },
    supply_cap: 10n ** 18n,
  },
  data: {
    ...{ b_rate: 10n ** 12n, d_rate: 10n ** 12n, ir_mod: ONE, last_time: 1_000n },
    ...{ b_supply: 1_000n * ONE, d_supply: 400n * ONE, ...p },
  },
})

test('the rate follows how much is lent out', () => {
  // Half of what's aimed for: 1% and half of 4%.
  const r = rates(pool(), 2_000_000)
  assert.equal(r.borrows, 0.03)
  // Lenders get that on the 40% that's lent out, less the pool's fifth.
  assert.equal(r.lends, 0.0096)
  assert.deepEqual(rates(pool({ d_supply: 0n }), 2_000_000), { lends: 0, borrows: 0.01 })
  assert.ok(rates(pool({ d_supply: 990n * ONE }), 2_000_000).borrows > 0.5)
})

test('interest since the last time somebody used the pool is added', () => {
  const year = 31_536_000n
  const k = untilNow(pool(), 2_000_000, 1_000n + year)
  assert.equal(owedOf(k, 400n * ONE), 412n * ONE)
  // Four fifths of those 12 go to who lent.
  assert.equal(lentOf(k, 1_000n * ONE), 10_096_000_000n)
  assert.deepEqual(untilNow(pool(), 2_000_000, 1_000n), pool())
  assert.deepEqual(untilNow(pool(), 2_000_000, 900n), pool())
})

const sides: Sides = { down: { usd: 0.4, counts: 0.75 }, owed: { usd: 1, owes: 0.95 } }
test('a loan stops well before the pool’s own limit, and says at which price it’s sold', () => {
  const put = 1_000n * ONE
  const most = mostOwed(put, sides)
  // $400 counts for $300, and what's owed for a little more than it is.
  assert.equal(most, 1_900_000_000n)
  const loan = { down: put, owed: most }
  assert.ok(Math.abs(covers(loan, sides) - EARN.covers) < 1e-6)
  assert.ok(Math.abs((soldAt(loan, sides) ?? 0) - 0.4 / 1.5) < 1e-6)
  assert.equal(isClose(loan, sides), false)
  assert.equal(isClose(loan, { ...sides, down: { ...sides.down, usd: 0.33 } }), true)
  const need = leastDown(most, sides)
  assert.ok(need > put && Number(need) / Number(put) < EARN.over + 1e-6)
  assert.ok(covers({ down: need, owed: most }, sides) > EARN.covers)
  // The pool wants at least $5 behind any loan.
  assert.ok((Number(leastDown(ONE, sides, 5)) / 1e7) * 0.4 * 0.75 >= 5)
})

test('what isn’t needed behind a loan can be taken back, and all of it once nothing is owed', () => {
  assert.equal(freeDown({ down: 500n, owed: 0n }, sides), 500n)
  const loan = { down: 1_000n * ONE, owed: 95n * ONE }
  const free = freeDown(loan, sides)
  assert.ok(free > 0n)
  assert.ok(covers({ ...loan, down: loan.down - free }, sides) >= EARN.covers)
  assert.equal(freeDown({ down: 100n * ONE, owed: 95n * ONE }, sides), 0n)
  assert.deepEqual(
    [covers({ down: 1n, owed: 0n }, sides), soldAt({ down: 1n, owed: 0n }, sides)],
    [Number.POSITIVE_INFINITY, undefined],
  )
})

test('nobody borrows on a price that’s missing, old, or not what the market says', () => {
  const now = 1_000_000_000
  const at = now / 1_000
  assert.equal(badPrice(undefined, 0.4, now), 'none')
  assert.equal(badPrice({ usd: 0, at }, 0.4, now), 'none')
  assert.equal(badPrice({ usd: 0.4, at: at - 700 }, 0.4, now), 'old')
  assert.equal(badPrice({ usd: 0.42, at }, 0.4, now), 'off')
  assert.equal(badPrice({ usd: 0.405, at }, 0.4, now), undefined)
  // A market that can't be read says nothing, so nobody knows whether the pool is right. Test money has none.
  assert.equal(badPrice({ usd: 0.4, at }, undefined, now), 'none')
  assert.equal(badPrice({ usd: 0.4, at }, 'untraded', now), undefined)
})

test('what was just done shows at once, and an older answer never undoes it', () => {
  const [usd, xlm] = [
    { id: 'usd', code: 'USDC' },
    { id: 'native', code: 'XLM' },
  ]
  const p: PoolNow = {
    ...{ block: 10, at: 0, status: 0, least: 0, coins: [] },
    mine: { lent: { usd: 5n }, down: {}, owed: {} },
  }
  const now = (
    does: 'lend' | 'take-out' | 'borrow' | 'pay-back',
    amount: string,
    more = {},
    block = 11,
    got?: string,
  ) => after(p, { kind: 'earn', does, coin: usd, amount, ...more }, block, got).mine
  assert.deepEqual(now('lend', '7')?.lent, { usd: 12n })
  // Nothing comes back from lending, and that's what Stellar says.
  assert.deepEqual(now('lend', '7', {}, 11, '0')?.lent, { usd: 12n })
  assert.deepEqual(now('take-out', '4')?.lent, { usd: 1n })
  assert.deepEqual(now('take-out', '4', {}, 11, '3')?.lent, { usd: 2n })
  assert.deepEqual(now('take-out', '4', { all: true })?.lent, { usd: 0n })
  const loan = now('borrow', '3', { down: { coin: xlm, amount: '20' } })
  assert.deepEqual([loan?.owed, loan?.down], [{ usd: 3n }, { native: 20n }])
  // The pool was read in that block or later, so it's in there already.
  assert.deepEqual(now('lend', '7', {}, 10)?.lent, { usd: 5n })
})

test('a sale that runs ends once enough is paid back, or put behind the loan', () => {
  const s: Sides = { down: { usd: 0.4, counts: 0.75 }, owed: { usd: 1, owes: 0.75 } }
  const l = { down: 400n * ONE, owed: 95n * ONE }
  assert.ok(covers(l, s) < 1)
  const { pays, puts } = endsSale(l, s)
  for (const now of [
    { ...l, owed: l.owed - pays },
    { ...l, down: l.down + puts },
  ])
    assert.ok(covers(now, s) >= EARN.frees && covers(now, s) < EARN.frees * 1.02)
  assert.deepEqual(endsSale({ down: 400n * ONE, owed: 50n * ONE }, s), { pays: 0n, puts: 0n })
  assert.deepEqual(
    [0, 1, 2, 4].map((status) => canFree({ status })),
    [true, true, false, false],
  )
  // Called off is called off, and anything else leaves it running.
  const p: PoolNow = {
    ...{ block: 10, at: 0, status: 0, least: 0, coins: [] },
    mine: { lent: {}, down: {}, owed: { usd: 9n }, sold: 5 },
  }
  const back = { kind: 'earn', does: 'pay-back', coin: { id: 'usd', code: 'USDC' }, amount: '4' } as const
  assert.deepEqual(after(p, { ...back, frees: true }, 11).mine, { lent: {}, down: {}, owed: { usd: 5n } })
  assert.equal(after(p, back, 11).mine?.sold, 5)
  // What's in a vault isn't in the pool.
  assert.equal(after(p, { ...back, does: 'lend', vault: 'gami' }, 11), p)
})

test('what goes into a vault and comes out is seen at once, and all of it leaves nothing', () => {
  const pot = { id: 'pot', coin: 'usd', all: 900n * ONE, free: 800n * ONE, open: true, share: 1.5 } as const
  const p: PoolNow = {
    ...{ block: 10, at: 0, status: 0, least: 0, coins: [], mine: { lent: {}, down: {}, owed: {} } },
    vaults: [{ ...pot, shares: 0n, mine: 0n, keeps: 0.01 }],
  }
  const one = { kind: 'earn', vault: 'pot', coin: { id: 'usd', code: 'USDC' } } as const
  const put = after(p, { ...one, does: 'lend', amount: `${100n * ONE}`, shares: `${66n * ONE}` }, 11)
  assert.deepEqual([put.vaults?.[0]?.mine, put.vaults?.[0]?.shares], [980_100_000n, 66n * ONE])
  assert.ok(hasAny(put) && !hasAny(p))
  const less = after(put, { ...one, does: 'take-out', amount: `${40n * ONE}` }, 12, `${49_005_0000n}`)
  assert.deepEqual([less.vaults?.[0]?.mine, less.vaults?.[0]?.shares], [490_050_000n, 33n * ONE])
  const none = after(less, { ...one, does: 'take-out', amount: '1', gets: `${48n * ONE}`, all: true }, 13)
  assert.ok(!hasAny(none))
})

test('paying everything back takes a speck more than is owed', () => {
  assert.equal(allOwed(1_000n * ONE), 10_005_000_001n)
  assert.equal(allOwed(1n), 3n)
})

test('a loan that isn’t covered well enough is stopped, whatever the page had worked out', () => {
  const now = 1_000_000_000
  const at = now / 1_000
  const usd = { id: 'usd', code: 'USDC' }
  const xlm = { id: 'native', code: 'XLM' }
  const both = { lends: 0, borrows: 0, left: 0n, room: 0n, open: true }
  const holds = (down: bigint, owed: bigint): PoolNow => ({
    ...{ block: 10, at, status: 0, least: 0 },
    coins: [
      { ...both, ...xlm, index: 0, counts: 0.75, owes: 0.75 },
      { ...both, ...usd, index: 1, counts: 0.95, owes: 0.95 },
    ],
    mine: { lent: {}, down: { native: down * ONE }, owed: { usd: owed * ONE } },
  })
  const good = { native: { usd: 0.42, at }, usd: { usd: 1, at } }
  const says = (
    p: PoolNow,
    w: Omit<Earn, 'kind'>,
    prices: Parameters<typeof loanStops>[3] = good,
    market: Market = 'untraded',
  ) => loanStops(p, { kind: 'earn', ...w }, 'usd', prices, market, now)
  const back = (n: bigint) => ({ does: 'take-back', coin: xlm, amount: `${n * ONE}` }) as const
  const borrow = (n: bigint, down: bigint) =>
    ({
      does: 'borrow',
      coin: usd,
      amount: `${n * ONE}`,
      down: { coin: xlm, amount: `${down * ONE}` },
    }) as const

  // 400 XLM behind 50 dollars: 146 may come back, and the pool itself would have given 230.
  assert.equal(says(holds(400n, 50n), back(146n)), undefined)
  assert.equal(says(holds(400n, 50n), back(230n)), 'too-much')
  assert.equal(says(holds(400n, 50n), { ...back(0n), all: true }), 'too-much')
  // The same XLM can't stand behind a second loan.
  assert.equal(says(holds(0n, 0n), borrow(50n, 260n)), undefined)
  assert.equal(says(holds(260n, 50n), borrow(50n, 0n)), 'too-much')
  // Without a price nobody knows, and once nothing is owed nobody has to.
  assert.equal(says(holds(400n, 50n), back(1n), {}), 'no-price')
  assert.equal(says(holds(400n, 50n), back(1n), { ...good, native: { usd: 0.42, at: at - 700 } }), 'no-price')
  assert.equal(says(holds(400n, 0n), { ...back(0n), all: true }, {}), undefined)
  // With real money the pool's price has to be the market's too, also when the market can't be read.
  const real = (market: Market) => says(holds(0n, 0n), borrow(50n, 260n), good, market)
  assert.equal(real({ native: 0.42, usd: 1 }), undefined)
  assert.equal(real({ native: 0.4, usd: 1 }), 'no-price')
  assert.equal(real({ usd: 1 }), 'no-price')
  assert.equal(real({}), 'no-price')
  // Paying back and putting down more are always fine.
  assert.equal(says(holds(1n, 50n), { does: 'pay-back', coin: usd, amount: '1' }, {}), undefined)
  assert.equal(says(holds(1n, 50n), { does: 'put-down', coin: xlm, amount: '1' }, {}), undefined)
  // What they earned waits for them, also with nothing left there.
  assert.deepEqual(rewardIds(holds(0n, 0n)), [0, 1, 2, 3])
})
