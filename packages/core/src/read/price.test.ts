import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { readWorth } from './price.ts'

const DAY = 86_400_000
const at = Math.floor(Date.now() / DAY) * DAY - 30 * DAY + 5_000
const real = globalThis.fetch
afterEach(() => {
  globalThis.fetch = real
})

/** Days of trading, the newest first: how many coins, and what was paid for them together. */
type Days = { sold: number; paid: number; close: number }[]
function traded(inDollars: Days, inXlm: Days, xlm: Days) {
  const answer = (days: Days) =>
    days.map(({ sold, paid, close }, i) => ({
      timestamp: String(at - 5_000 - i * DAY),
      ...{ close: String(close), base_volume: String(sold), counter_volume: String(paid) },
    }))
  globalThis.fetch = (async (link: string | URL | Request) => {
    const q = new URL(String(link)).searchParams
    const days =
      q.get('base_asset_type') === 'native'
        ? xlm
        : q.get('counter_asset_type') === 'native'
          ? inXlm
          : inDollars
    return Response.json({ _embedded: { records: answer(days) } })
  }) as typeof fetch
}
const XLM: Days = [{ sold: 1_000_000, paid: 400_000, close: 0.4 }]
const coin = (code: string) => `${code}:GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN`

test('what an old payment was worth', async () => {
  // The last trade of the day was a speck at a silly price. What everybody paid that day is what counts.
  traded([{ sold: 5_000, paid: 5_000, close: 900 }], [], XLM)
  assert.equal(await readWorth(coin('ONE'), at), 1)
  // Hardly anybody bought it, so nobody can say.
  traded([{ sold: 1, paid: 900, close: 900 }], [], XLM)
  assert.equal(await readWorth(coin('TWO'), at), undefined)
  // Mostly traded for XLM.
  traded([{ sold: 1, paid: 900, close: 900 }], [{ sold: 20_000, paid: 50_000, close: 2.5 }], XLM)
  assert.equal(await readWorth(coin('THREE'), at), 1)
})

test('one big trade at a silly price', async () => {
  const honest = { sold: 300, paid: 300, close: 1 }
  // It's bigger than all the others together, and still it isn't what the coin costs.
  traded([honest, honest, { sold: 100, paid: 3_000, close: 30 }, honest, honest, honest], [], XLM)
  assert.equal(await readWorth(coin('FOUR'), at), 1)
  // This one really went up, and stayed there.
  const up = { sold: 100, paid: 500, close: 5 }
  traded([up, up, up, honest, honest, honest], [], XLM)
  assert.equal(await readWorth(coin('FIVE'), at), 5)
  // Days of wild trading with real money, and since then only pennies, all for the same price.
  const pennies = { sold: 0.2, paid: 0.2, close: 1 }
  const wild = { sold: 9_000, paid: 26_000, close: 3 }
  traded([pennies, pennies, pennies, pennies, wild, wild, wild], [], XLM)
  assert.equal(await readWorth(coin('SIX'), at), 1)
})
