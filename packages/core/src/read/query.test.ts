import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { OurServer } from '../server/index.ts'
import type { Home } from './home.ts'
import { homeQuery } from './query.ts'
import type { Row } from './rows.ts'

const NOW = Date.now()
const ME = 'GDRXE2BQUC3AZNPVFSCEZ76NJ3WWL25FYFK6RGZGIEKWE4SOOHSUJUJ6'
const row = (hash: string): Row => ({ id: hash, hash, at: NOW - 60_000, kind: 'sent', amount: '1' })
const money = (amount: string, block: number): Home => ({
  ...{ address: ME, block, opened: true, oldKey: false, memo: false, things: 0, offered: '0', prices: {} },
  coins: [{ id: 'native', code: 'XLM', amount }],
})
const known: Home = {
  ...{ ...money('10', 10), history: { rows: [row('a')] } },
  ...{ read: NOW - 3_600_000, sure: { block: 10, at: NOW } },
}

/** Asks once, with what our server says and when. Stellar itself doesn't answer. */
async function look(server: { money: () => Promise<Home>; home: () => Promise<Home> }) {
  const shown: Home[] = []
  let kept = known
  const q = homeQuery(server as unknown as OurServer, 'testnet', ME)
  const client = {
    getQueryData: () => kept,
    setQueryData: (_: unknown, v: unknown) => {
      kept = q.structuralSharing(kept, v)
      shown.push(kept)
    },
  }
  const real = globalThis.fetch
  globalThis.fetch = () => Promise.reject(new Error('silent'))
  try {
    const last = await q
      .queryFn({ signal: new AbortController().signal, client })
      .then((h) => q.structuralSharing(kept, h))
      .catch(() => undefined)
    await new Promise((done) => setTimeout(done, 60))
    return { shown, last }
  } finally {
    globalThis.fetch = real
  }
}
const after = <T>(ms: number, v: T) => new Promise<T>((done) => setTimeout(done, ms, v))

test('The money shows first, over the list as it was, and still counts as the look before it', async () => {
  const { shown, last } = await look({
    money: () => after(0, money('9', 11)),
    home: () => after(20, { ...money('9', 11), history: { rows: [row('b'), row('a')] } }),
  })
  assert.deepEqual(
    shown.map((h) => [h.coins[0]?.amount, h.history?.rows.length, h.read]),
    [['9', 1, known.read]],
  )
  assert.equal(last?.history?.rows.length, 2)
  assert.ok((last?.read ?? 0) >= NOW)
})

test('A list that comes with an older balance isn’t thrown away, and the newer balance stays', async () => {
  const { last } = await look({
    money: () => after(0, money('8', 12)),
    home: () => after(20, { ...money('9', 11), history: { rows: [row('b'), row('a')] } }),
  })
  assert.deepEqual([last?.coins[0]?.amount, last?.block, last?.history?.rows.length], ['8', 12, 2])
})

test('Once our server failed, its late balance never comes over what Stellar said', async () => {
  const { shown } = await look({
    money: () => after(30, money('9', 11)),
    home: () => Promise.reject(new Error('down')),
  })
  assert.deepEqual(shown, [])
})
