import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { OurServer } from '../server/index.ts'
import type { Home } from './home.ts'
import { homeQuery, shownSince } from './query.ts'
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

type Fetch = typeof globalThis.fetch
/** Asks once, with what our server says and when. Stellar itself doesn't answer, unless there's a `stellar`. */
async function look(
  server: { money: () => Promise<Home>; home: () => Promise<Home> },
  stellar: Fetch = () => Promise.reject(new Error('silent')),
) {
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
  globalThis.fetch = stellar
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

/** Stellar's public server, whose clock says 100 seconds less than this device's. One payment came 30 seconds ago. */
const SLOW = 100_000
const PAYER = 'GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN'
const horizon =
  (pages = 1): Fetch =>
  async (to) => {
    const url = new URL(String(to))
    const iso = (at: number) => new Date(at - SLOW).toISOString()
    const answer = (v: unknown) => new Response(JSON.stringify(v), { status: 200 })
    if (url.pathname === '/') return answer({ history_latest_ledger_closed_at: iso(NOW) })
    if (!url.pathname.endsWith('/operations')) return new Response('{}', { status: 503 })
    const page = Number(url.searchParams.get('cursor') ?? 0)
    // A full page is what says there's more, so every one but the last is full.
    const records = Array.from({ length: page + 1 < pages ? 60 : 1 }, (_, n) => ({
      ...{ id: `${page}-${n}`, paging_token: `${page + 1}`, transaction_hash: `h${page}-${n}` },
      ...{ type: 'payment', from: PAYER, to: ME, source_account: PAYER, amount: '25.0000000' },
      ...{ asset_type: 'native', transaction_successful: true },
      created_at: iso(NOW - 30_000 - page * 3_600_000),
      transaction: { source_account: PAYER, memo_type: 'none', fee_account: PAYER, fee_charged: '100' },
    }))
    return answer({ _embedded: { records } })
  }

test('What Stellar says itself counts as landed, by this device’s clock however wrong it is', async () => {
  const real = globalThis.fetch
  globalThis.fetch = horizon()
  try {
    const [r] = await shownSince('testnet', ME, 0)
    assert.equal(r?.amount, '25.0000000')
    // Give or take the time this test takes.
    assert.ok(Math.abs((r?.landed ?? 0) - (NOW - 30_000)) < 5_000, `${(r?.landed ?? 0) - NOW}`)
  } finally {
    globalThis.fetch = real
  }
})

test('It reads back as far as it has to, and no further', async () => {
  const real = globalThis.fetch
  let asked = 0
  const answer = horizon(5)
  globalThis.fetch = (to, how) => {
    if (String(to).includes('/operations')) asked++
    return answer(to, how)
  }
  try {
    const rows = await shownSince('testnet', ME, NOW - 3_000_000)
    assert.equal(asked, 2, `${asked} pages, ${rows.length} rows`)
  } finally {
    globalThis.fetch = real
  }
})
