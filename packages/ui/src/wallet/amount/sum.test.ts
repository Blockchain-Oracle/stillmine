import { expect, test } from 'vitest'
import {
  cut,
  filled,
  first,
  type Ground,
  isOver,
  MONEY,
  moved,
  press,
  quickOf,
  rounds,
  type Sum,
  saysOf,
  turned,
  typed,
} from './sum.ts'

const USDC = 'USDC:G1'
const AQUA = 'AQUA:G2'
const buy = (more: Partial<Ground> = {}): Ground => ({
  ...{ from: { id: USDC, usd: 1, free: 2_315_000_000n }, other: { id: 'native', usd: 0.1093 } },
  ...{ rate: 1, places: 2, quick: { dollars: [10, 25, 50] } },
  ...more,
})
const sell = (free = 99_925_432_101n, more: Partial<Ground> = {}): Ground => ({
  ...{ from: { id: 'native', usd: 0.1093, free }, other: { id: 'native', usd: 0.1093 } },
  ...{ rate: 1, places: 2, quick: { parts: [25, 50, 75] } },
  ...more,
})

test('it opens on the smallest amount, and on all of it when that is more than they have', () => {
  expect(first(buy(), USDC)).toMatchObject({ text: '10', unit: MONEY, part: 0 })
  const little = buy({ from: { id: USDC, usd: 1, free: 32_000_000n } })
  expect(first(little, USDC)).toMatchObject({ text: '3.20', part: 'max' })
  expect(saysOf(first(little, USDC), little)).toEqual({ gives: 32_000_000n })
  // Nothing in the wallet: any amount can be looked at.
  const none = buy({ from: { id: USDC, usd: 1, free: 0n } })
  expect(first(none, USDC)).toMatchObject({ text: '10', part: 0 })
  expect(quickOf(first(none, USDC), none, true).map((q) => q.off)).toEqual([false, false, false])
})

test('all of it is every last unit, in whichever way it is written', () => {
  const g = sell()
  const max = press(first(g, USDC), 'max', g)
  expect(max.text).toBe('9992.5432101')
  expect(saysOf(max, g)).toEqual({ gives: 99_925_432_101n })
  const inDollars = turned(max, g)
  expect(inDollars.text).toBe('1092.18')
  expect(saysOf(inDollars, g)).toEqual({ gives: 99_925_432_101n })
  expect(saysOf(press(max, 1, g), g)).toEqual({ gives: 49_962_716_050n })
})

test('a quarter of very little says how much it is', () => {
  const g = sell(100n, {
    from: { id: 'BTC:G3', usd: 48_600, free: 100n },
    other: { id: 'BTC:G3', usd: 48_600 },
  })
  const s = first(g, USDC)
  expect(s).toMatchObject({ text: '0.0000025', part: 0 })
  expect(saysOf(s, g)).toEqual({ gives: 25n })
})

test('dollars are sold as dollars', () => {
  const g = sell(2_315_000_000n, { from: { id: USDC, usd: 1, free: 2_315_000_000n }, other: undefined })
  const s = first(g, USDC)
  expect(s).toMatchObject({ text: '57.87', unit: MONEY, part: 0 })
  expect(saysOf(s, g)).toEqual({ gives: 578_750_000n })
  expect(press(s, 'max', g).text).toBe('231.50')
})

test('money becomes units without losing any, and typing all they are told they have is all of it', () => {
  const g = buy()
  for (const [text, gives] of [
    ['0.29', 2_900_000n],
    ['1.1', 11_000_000n],
    ['231.50', 2_315_000_000n],
  ] as const)
    expect(saysOf({ text, unit: MONEY }, g)).toEqual({ gives })
  const rounded = buy({ from: { id: USDC, usd: 1, free: 2_314_980_001n } })
  expect(saysOf({ text: '231.50', unit: MONEY }, rounded)).toEqual({ gives: 2_314_980_001n })
  expect(isOver({ text: '231.50', unit: MONEY }, rounded)).toBe(false)
  expect(isOver({ text: '231.51', unit: MONEY }, rounded)).toBe(true)
})

test('typed in the coin they buy, it is what they get, and what it costs decides if they have enough', () => {
  const g = buy()
  const s = typed(turned(first(g, USDC), g), '91', g)
  expect(saysOf(s, g)).toEqual({ gets: 910_000_000n })
  expect(isOver(s, g)).toBe(false)
  expect(isOver(s, g, 2_315_000_001n)).toBe(true)
  expect(isOver(typed(s, '9000', g), g)).toBe(true)
})

test('turning it round twice brings back what they wrote, unless they typed since', () => {
  const g = buy()
  const s: Sum = { text: '12.34', unit: MONEY }
  const there = turned(s, g, 112.9876)
  expect(there.text).toBe('112.98')
  expect(turned(there, g)).toMatchObject(s)
  expect(turned(typed(there, '100', g), g).text).toBe('10.93')
})

test('another coin that pays keeps the worth, and the other side starts anew', () => {
  const g = buy({ other: { id: AQUA, usd: 0.0002 } })
  const xlm = { ...g, from: { id: 'native', usd: 0.1093, free: 50_000_000_000n } }
  expect(moved({ text: '12', unit: MONEY }, g, xlm, USDC)).toEqual({
    text: '12.00'.replace('.00', ''),
    unit: MONEY,
  })
  expect(moved({ text: '5000', unit: AQUA }, g, xlm, USDC)).toEqual({ text: '5000', unit: AQUA })
  expect(moved(press(first(g, USDC), 'max', g), g, xlm, USDC).part).toBe('max')
  expect(moved(first(buy(), USDC), buy(), sell(), USDC)).toMatchObject({ unit: 'native', part: 0 })
})

test('other money gets round amounts of its own, and coins too', () => {
  const naira = buy({ rate: 1_480 })
  expect(quickOf(first(naira, USDC), naira).map((q) => q.text)).toEqual(['20000', '50000', '100000'])
  const yen = buy({ rate: 151, places: 0 })
  expect(typed(first(yen, USDC), '12.5', yen).text).toBe('12')
  const g = buy()
  expect(quickOf(turned(first(g, USDC), g), g).map((q) => q.text)).toEqual(['100', '200', '500'])
  expect(rounds([1.28, 3.2, 6.4])).toEqual([1, 5, 10])
  expect(rounds([13, 14, 15])).toEqual([10, 20, 50])
  expect(cut(rounds([0.00021])[0] ?? 0, 7)).toBe('0.0002')
  expect(cut(1e-7, 7)).toBe('0.0000001')
})

test('a coin without a price is only typed in itself', () => {
  const g = sell(80_000_000n, { from: { id: AQUA, free: 80_000_000n }, other: { id: AQUA } })
  const s = first(g, USDC)
  expect(s).toMatchObject({ unit: AQUA, part: 0 })
  expect(saysOf(s, g)).toEqual({ gives: 20_000_000n })
  expect(filled(s, 10_000_000n, g)).toEqual({ text: '1', unit: AQUA })
})
