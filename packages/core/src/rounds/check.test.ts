import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { ROUND, type RoundCoin } from '../config/index.ts'
import {
  closesAt,
  endsAt,
  isRound,
  nextRound,
  type Point,
  roundIn,
  roundName,
  type Side,
  type Went,
} from './check.ts'
import { aheadIn, liveRound, paidFor, phaseOf, swing, timesFor, wouldEnd, wouldGet } from './turns.ts'

const coins = Object.keys(ROUND.coins) as RoundCoin[]
const NIGHT = 1_798_588_800
const DOLLAR = ROUND.dollar

test('what a bet brings is the contract’s own sum, to the unit', () => {
  const file = new URL('../../../../contracts/tests/rounds.json', import.meta.url)
  const cases = JSON.parse(readFileSync(file, 'utf8')) as [string, string, string, string, Went, string][]
  assert.equal(cases.length, 300)
  for (const [up, down, mineUp, mineDown, went, got] of cases) {
    const pot = { up: BigInt(up), down: BigInt(down) }
    assert.equal(String(paidFor(pot, { up: BigInt(mineUp), down: BigInt(mineDown) }, went)), got)
  }
})

test('at every second exactly one round of each length takes bets, and the contract takes them', () => {
  for (const minutes of ROUND.minutes)
    for (let i = 0; i < 3_000; i++) {
      const now = NIGHT + i * 61
      const r = nextRound('BTC', minutes, now)
      assert.ok(isRound(r))
      assert.ok(now < closesAt(r) && closesAt(r) - now <= minutes * 60)
      assert.equal(phaseOf(r, now), 'bet')
      const live = liveRound('BTC', minutes, now)
      assert.ok(live.start <= now && now < endsAt(live))
    }
})

test('the four times of one round', () => {
  const r = { coin: 'BTC', minutes: 5, start: NIGHT + 600 } as const
  const at = (seconds: number) => phaseOf(r, NIGHT + seconds)
  assert.deepEqual(
    [at(299), at(300), at(599), at(600), at(899), at(900)],
    [...['bet', 'made', 'made', 'runs', 'runs', 'asks']],
  )
})

test('a round’s name is read back, and nothing else is a round', () => {
  for (const coin of coins) {
    const r = nextRound(coin, 15, NIGHT)
    assert.deepEqual(roundIn(roundName(r)), r)
  }
  for (const no of [
    'BTC-5-1',
    'BTC-5-1798588801',
    'BTC-6-1798588800',
    'DOGE-5-1798588800',
    'BTC-05-1798588800',
  ])
    assert.equal(roundIn(no), undefined, no)
  for (const no of [
    '',
    'BTC',
    'BTC-5-1798588800-1',
    'BTC-5-1798588800.0',
    'toString-5-1798588800',
    'BTC-5-1e9',
  ])
    assert.equal(roundIn(no), undefined, no)
})

test('nobody on the other side is said before, and brings everything back', () => {
  assert.equal(timesFor({ up: 0n, down: 0n }, 'up'), undefined)
  assert.equal(timesFor({ up: 50n * DOLLAR, down: 0n }, 'up'), undefined)
  assert.equal(wouldGet({ up: 50n * DOLLAR, down: 0n }, 20n * DOLLAR, 'up'), 20n * DOLLAR)
  assert.equal(paidFor({ up: DOLLAR, down: 0n }, { up: DOLLAR, down: 0n }, 'up'), DOLLAR)
  // Whoever comes first on the empty side makes it a round.
  assert.equal(timesFor({ up: 50n * DOLLAR, down: 0n }, 'down'), 49.5)
})

test('what more on a side would bring is what the contract pays once it’s in', () => {
  const pot = { up: 55n * DOLLAR, down: 80n * DOLLAR }
  for (const side of ['up', 'down'] as Side[]) {
    const mine = { up: 0n, down: 0n, [side]: 3n * DOLLAR }
    const now = { ...pot, [side]: pot[side] + 20n * DOLLAR }
    const has = { ...mine, [side]: 23n * DOLLAR }
    assert.equal(wouldGet(pot, 20n * DOLLAR, side, mine), paidFor(now, has, side))
  }
})

test('the average that decides: only the last five minutes count, and the rest at today’s price', () => {
  const end = NIGHT + 900
  const line: Point[] = [
    { at: end - 900, usd: 10 },
    { at: end - 300, usd: 100 },
    { at: end - 150, usd: 200 },
  ]
  assert.equal(wouldEnd([], end, end), undefined)
  assert.equal(wouldEnd(line.slice(0, 1), end, end - 600), 10)
  assert.equal(wouldEnd(line, end, end - 150), 150)
  assert.equal(wouldEnd(line, end, end), 150)
  assert.equal(wouldEnd(line, end, end + 40), 150)
  // One that began before the five minutes counts from their start.
  assert.equal(
    wouldEnd(
      [
        { at: end - 1_000, usd: 100 },
        { at: end - 100, usd: 400 },
      ],
      end,
      end,
    ),
    200,
  )
})

test('a side is named only when the lead is more than one usual swing', () => {
  const r = { coin: 'BTC', minutes: 5, start: NIGHT + 600 } as const
  const end = endsAt(r)
  const flat = (usd: number): Point[] => [{ at: end - 400, usd }]
  // Both formulas meet at five minutes.
  assert.ok(Math.abs(swing('BTC', 48_000, 300) - swing('BTC', 48_000, 300.001)) < 0.001)
  assert.ok(Math.abs(swing('BTC', 48_000, 300) - 48_000 * ROUND.coins.BTC.moves * Math.sqrt(5 / 3)) < 0.001)
  assert.equal(aheadIn(r, 48_000, [], end - 60), undefined)
  assert.equal(aheadIn(r, 48_000, flat(48_002), end - 60), 'close')
  assert.deepEqual(aheadIn(r, 48_000, flat(48_097), end - 60), { side: 'up', by: 97 })
  assert.deepEqual(aheadIn(r, 48_000, flat(47_903), end - 60), { side: 'down', by: 97 })
  assert.equal(aheadIn(r, 48_000, flat(48_000), end), 'close')
  // The price alone would say down here. Four minutes above it say up.
  const turned: Point[] = [
    { at: end - 300, usd: 48_100 },
    { at: end - 30, usd: 47_990 },
  ]
  assert.equal((aheadIn(r, 48_000, turned, end - 20) as { side: Side }).side, 'up')
})
