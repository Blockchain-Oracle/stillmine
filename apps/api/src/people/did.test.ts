import assert from 'node:assert/strict'
import { test } from 'node:test'
import { USDC } from '@stillmine/core/config'
import { resultsOf } from '@stillmine/core/market/results'
import type { Row } from '@stillmine/core/read/rows'
import { isMoney } from '@stillmine/core/social'
import type { Ended } from '@stillmine/core/trade/ended'

process.env.DATA = ':memory:'
const { didOf, keptOf } = await import('./did.ts')

const T = 1_798_000_000
const dollars = { id: USDC.testnet, code: 'USDC' }
const row = (r: Partial<Row>): Row => ({
  id: `${Math.random()}`,
  hash: 'h',
  at: T * 1_000,
  kind: 'swapped',
  ...r,
})

test('a row of the history is a trade at that minute’s price, in seconds', () => {
  const asked: number[] = []
  const kept = keptOf('testnet', row({ kind: 'sent', coin: dollars, amount: '5' }), (_, at) => {
    asked.push(at)
    return 1
  })
  // Dollars that left end nothing.
  assert.deepEqual(kept, [])
  assert.deepEqual(asked, [T])
})
test('a round is lost only when it’s over and paid nothing, and money back is nobody’s win', () => {
  const start = Math.ceil(T / 300) * 300 + 600
  const bet = (n: number) =>
    keptOf(
      'testnet',
      row({
        kind: 'bet',
        coin: dollars,
        amount: '10',
        round: { name: `BTC-5-${start + n * 300}`, side: 'up', puts: '10' },
      }),
    )
  const paid = (n: number, amount: string) =>
    keptOf(
      'testnet',
      row({
        kind: 'paid-out',
        at: (start + n * 300 + 330) * 1_000,
        coin: dollars,
        amount,
        round: { name: `BTC-5-${start + n * 300}` },
      }),
    )
  const kept = [...bet(0), ...bet(1), ...bet(2), ...paid(1, '19.7'), ...paid(2, '10')]
  const at = (now: number) => {
    const { done, open } = resultsOf(didOf(kept, [], [], now), isMoney)
    return { done: done.map((t) => t.won), open: open.length }
  }
  assert.deepEqual(at(start + 310), { done: [970], open: 1 })
  assert.deepEqual(at(start + 5_000), { done: [-1_000, 970], open: 0 })
})
test('a long that closed in parts starts when they opened it, and stays open while some is left', () => {
  const open = keptOf(
    'testnet',
    row({
      kind: 'trade',
      coin: dollars,
      amount: '10',
      trade: { does: 'open', on: 'ETH', long: true, times: 5 },
    }),
  )
  const part = (at: number, back: string, left?: string): Ended => ({
    ...{ by: 'noether', id: '7', on: 'ETH', long: true, times: 5, put: '50000000', back, size: '250000000' },
    ...({ from: '16000000000', why: 'self', at, hash: `e${at}`, ...(left && { left }) } as const),
  })
  const parts = [part(T + 100, '60000000', '1'), part(T + 200, '45000000')]
  const [d] = didOf(open, parts, [], T + 300)
  assert.deepEqual(d, {
    ...{
      kind: 'perp',
      id: 'noether-7',
      coin: 'ETH',
      up: true,
      times: 5,
      put: 1_000,
      back: 1_050,
      from: 1_600,
    },
    ...{ to: undefined, opened: T, closed: T + 200, hash: 'h' },
  })
})
