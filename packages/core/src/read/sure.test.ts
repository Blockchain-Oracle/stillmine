import assert from 'node:assert/strict'
import { test } from 'node:test'
import { arrivals } from './arrivals.ts'
import type { Came } from './came.ts'
import type { Story } from './helpers.ts'
import type { History, Home } from './home.ts'
import type { Account } from './index.ts'
import type { Row } from './rows.ts'
import { type Source, sure, sureMoney } from './sure.ts'

const NOW = Date.now()
const row = (hash: string, amount: string, at = NOW - 5_000): Row => ({
  ...{ id: hash, hash, at, kind: 'received', amount, who: 'GA' },
  coin: { id: 'native', code: 'XLM' },
})
const old = row('a', '10', NOW - 60_000)
const home = (amount: string, block: number, rows: Row[] = [old]): Home => ({
  ...{ address: 'GME', block, opened: true, oldKey: false, memo: false, things: 0, offered: '0' },
  coins: [{ id: 'native', code: 'XLM', amount }],
  ...{ prices: {}, history: { rows }, sure: { block, at: NOW } },
})
/** What anyone sees. When Stellar was last asked is only for the next look. */
const seen = ({ sure, ...h }: Home) => h
const came = (hash: string, units: bigint): Came => ({
  ...{ to: 'GME', from: 'GA', coin: 'native', units, hash, block: 11, landed: NOW - 5_000 },
})
const at = Promise.resolve()
const wait = () => at
/** Stellar, with its answers in order. The last one is repeated. */
const stellar = (
  accounts: (Account | 'silent')[],
  all: Came[] | 'silent' = [],
  record: History | 'silent' = 'silent',
  story?: Story,
) => {
  const asked = { account: 0, came: 0 }
  const source: Source = {
    account: async () => {
      const a = accounts[Math.min(asked.account++, accounts.length - 1)]
      if (!a || a === 'silent') throw new Error('silent')
      return a
    },
    came: async () => {
      asked.came++
      if (all === 'silent') throw new Error('silent')
      return { all, whole: true, since: 0 }
    },
    record: async () => {
      if (record === 'silent') throw new Error('silent')
      return record
    },
    behind: async () => {
      if (!story) throw new Error('silent')
      return story
    },
  }
  return { asked, source }
}

test('Nothing is asked when there’s no more money than before', async () => {
  const s = stellar(['silent'], 'silent')
  const less = home('4', 11, [{ ...row('b', '6'), kind: 'sent' }, old])
  assert.deepEqual(seen(await sure(home('10', 10), less, s.source, wait)), seen(less))
  assert.deepEqual(s.asked, { account: 0, came: 0 })
})

test('Real money shows as our server tells it', async () => {
  const now = home('35', 11, [row('b', '25'), old])
  const s = stellar([home('35', 11)], [came('b', 250_000_000n)])
  const real = { ...row('b', '25'), landed: NOW - 5_000 }
  assert.deepEqual(seen(await sure(home('10', 10), now, s.source, wait)), seen(home('35', 11, [real, old])))
})

test('Stellar’s record runs behind, so it’s asked again before anyone is called a liar', async () => {
  const now = home('35', 11)
  const s = stellar([home('10', 10), 'silent', home('35', 11)])
  assert.equal((await sure(home('10', 10), now, s.source, wait)).coins[0]?.amount, '35')
  assert.equal(s.asked.account, 3)
})

test('Money that isn’t there never shows, however far ahead the answer says it is', async () => {
  for (const block of [11, 99_999]) {
    const s = stellar([home('10', 11)])
    const shown = await sure(home('10', 10), home('1010', block), s.source, wait)
    assert.deepEqual([shown.coins[0]?.amount, shown.block], ['10', 11])
  }
})

test('A coin that was never there is a rise too, and so is the first answer of all', async () => {
  const more = home('10', 11)
  more.coins.push({ id: 'USDC:GB', code: 'USDC', amount: '500' })
  assert.equal((await sure(home('10', 10), more, stellar([home('10', 11)]).source, wait)).coins.length, 1)
  const first = await sure(undefined, home('1010', 11), stellar([home('10', 11)]).source, wait)
  assert.equal(first.coins[0]?.amount, '10')
})

test('A payment Stellar never heard of isn’t in the list, and neither is one told too big', async () => {
  const now = home('10', 11, [row('fake', '25'), row('b', '25'), old])
  const s = stellar([home('10', 11)], [came('b', 10_000_000n)])
  const shown = await sure(home('10', 10), now, s.source, wait)
  assert.deepEqual(shown.history?.rows, [old])
})

test('When Stellar can’t be reached, a payment shows but is never news', async () => {
  const [before, now] = [home('10', 10), home('35', 11, [row('b', '25'), old])]
  const shown = await sure(before, now, stellar(['silent'], 'silent').source, wait)
  assert.deepEqual(shown.history?.rows, [{ ...row('b', '25'), unsure: true }, old])
  assert.deepEqual(arrivals(before, shown), [])
  // Once Stellar shows it, it is.
  const later = await sure(shown, now, stellar([now], [came('b', 250_000_000n)]).source, wait)
  assert.equal(arrivals(shown, later)[0]?.amount, '25')
})

test('A made-up payment from before Stellar’s log is never news, and isn’t looked up for ever', async () => {
  const [before, long] = [home('10', 10, []), row('fake', '500', NOW - 30 * 86_400_000)]
  const s = stellar([before], [])
  const source = { ...s.source, came: async () => ({ all: [], whole: true, since: NOW - 6 * 86_400_000 }) }
  const shown = await sure(before, home('10', 11, [long]), source, wait)
  assert.deepEqual(arrivals(before, shown), [])
  const again = await sure(shown, home('10', 12, [long]), s.source, wait)
  assert.equal(s.asked.came, 0)
  assert.deepEqual(arrivals(shown, again), [])
})

test('One older than Stellar’s log is looked up in its record: a real one stays, a made-up one goes', async () => {
  const then = NOW - 30 * 86_400_000
  const now = home('10', 11, [old, row('was', '7', then), row('fake', '500', then)])
  const record = { rows: [old, row('was', '7', then), row('first', '1', then - 1_000)], more: 'x' }
  const s = stellar([now], [], record)
  const source = { ...s.source, came: async () => ({ all: [], whole: true, since: NOW - 6 * 86_400_000 }) }
  const before = home('10', 10)
  const shown = await sure(before, now, source, wait)
  assert.deepEqual(
    shown.history?.rows.map((r) => [r.hash, r.unsure]),
    [
      ['a', undefined],
      ['was', undefined],
    ],
  )
  assert.deepEqual(arrivals(before, shown, NOW - 60_000), [])
  // A record that doesn’t go back that far proves nothing.
  const short = stellar([now], [], { rows: [old], more: 'x' })
  const kept = await sure(before, now, { ...source, record: short.source.record }, wait)
  assert.equal(kept.history?.rows.at(-1)?.unsure, true)
})

test('A real payment that was kept from us isn’t the one a customer just made', async () => {
  const before = home('10', 10)
  const hidden = { ...came('b', 250_000_000n), landed: NOW - 3_600_000 }
  const now = home('35', 900, [row('b', '25'), old])
  const shown = await sure(before, now, stellar([now], [hidden]).source, wait)
  assert.deepEqual(arrivals(before, shown, NOW - 60_000), [])
})

test('One false block number doesn’t make every later answer look old', async () => {
  const before = { ...home('10', 10), read: NOW - 5_000 }
  assert.equal((await sure(before, home('10', 9_999_999), stellar([home('10', 12)]).source, wait)).block, 12)
  assert.equal((await sure(before, home('10', 9_999_999), stellar(['silent']).source, wait)).block, 10)
  const usual = stellar(['silent'])
  assert.equal((await sure(before, home('10', 11), usual.source, wait)).block, 11)
  assert.equal(usual.asked.account, 0)
})

test('A block number can’t creep up in small steps either', async () => {
  let shown = home('10', 1_000)
  const s = stellar([home('10', 1_001)])
  for (let i = 1; i <= 20; i++) shown = await sure(shown, home('10', 1_000 + i * 50), s.source, wait)
  assert.ok(shown.block < 1_100, String(shown.block))
})

test('Many small payments in one transaction are never told as many large ones', async () => {
  const before = home('10', 10)
  const specks = Array.from({ length: 59 }, (_, i) => ({ ...row('b', '0.0000001'), id: `b-${i}` }))
  const now = home('20.0000059', 11, [...specks, row('b', '10'), old])
  const all = [came('b', 100_000_000n), ...specks.map(() => came('b', 1n))]
  const shown = await sure(before, now, stellar([now], all).source, wait)
  assert.equal(shown.history?.rows.length, 61)
  assert.equal(arrivals(before, shown)[0]?.amount, '10.0000059')
})

test('A real payment told twice isn’t two', async () => {
  const before = home('10', 10)
  const now = home('35', 11, [{ ...row('b', '25'), id: 'b2' }, row('b', '25'), old])
  const shown = await sure(before, now, stellar([now], [came('b', 250_000_000n)]).source, wait)
  assert.deepEqual(arrivals(before, shown), [])
  // Neither is one that's told again later.
  const once = await sure(
    before,
    home('35', 11, [row('b', '25'), old]),
    stellar([now], [came('b', 250_000_000n)]).source,
    wait,
  )
  const again = await sure(once, now, stellar([now], [came('b', 250_000_000n)]).source, wait)
  assert.deepEqual(again.history?.rows, [old])
})

test('One transaction can bring two coins, and each is told as itself', async () => {
  const before = home('10', 10)
  const usdc = { ...row('b', '7'), id: 'b-1', coin: { id: 'USDC:GB', code: 'USDC' } }
  const now = home('35', 11, [row('b', '25'), usdc, old])
  const all = [came('b', 250_000_000n), { ...came('b', 70_000_000n), coin: 'USDC:GB' }]
  const shown = await sure(before, now, stellar([now], all).source, wait)
  assert.deepEqual(
    arrivals(before, shown).map((a) => [a.code, a.amount]),
    [
      ['XLM', '25'],
      ['USDC', '7'],
    ],
  )
})

test('Who paid is what Stellar says, now and in every later answer', async () => {
  const before = home('10', 10)
  const now = home('35', 11, [{ ...row('b', '25'), who: 'GFRIEND' }, old])
  const shown = await sure(before, now, stellar([now], [came('b', 250_000_000n)]).source, wait)
  assert.equal(shown.history?.rows[0]?.who, 'GA')
  assert.equal(
    (await sure(shown, now, stellar(['silent'], 'silent').source, wait)).history?.rows[0]?.who,
    'GA',
  )
})

test('The first answer of all can’t name a block from the future either', async () => {
  for (const amount of ['0', '10']) {
    const s = stellar([home(amount, 12)])
    const { block } = await sure(undefined, home(amount, 9_999_999), s.source, wait)
    assert.ok(block < 100, `${amount}: ${block}`)
  }
  assert.equal((await sure(undefined, home('0', 9_999_999), stellar(['silent']).source, wait)).block, 0)
  assert.equal((await sure(undefined, home('10', 11), stellar([home('10', 11)]).source, wait)).block, 11)
})

test('The money that shows before the history is held against Stellar as well', async () => {
  const { history: _, ...now } = home('35', 11)
  const lie = stellar([home('10', 11)])
  assert.equal((await sureMoney(home('10', 10), now, lie.source, wait)).coins[0]?.amount, '10')
  const first = stellar([home('10', 11)])
  assert.equal((await sureMoney(undefined, now, first.source, wait)).coins[0]?.amount, '10')
  const real = stellar([home('35', 11)])
  assert.equal((await sureMoney(home('10', 10), now, real.source, wait)).coins[0]?.amount, '35')
})

test('That an old key is off counts only once Stellar says so', async () => {
  const on = { ...home('10', 10), oldKey: true }
  const claim = home('10', 11)
  const told = (s: ReturnType<typeof stellar>, before?: Home) => sure(before, claim, s.source, wait)
  assert.equal((await told(stellar([{ ...claim, oldKey: true }]), on)).oldKey, true)
  assert.equal((await told(stellar([{ ...claim, oldKey: true }]))).oldKey, true)
  assert.equal((await told(stellar(['silent']), on)).oldKey, true)
  assert.equal((await told(stellar([on, claim]), on)).oldKey, false)
})

test('What couldn’t be checked is checked at the next answer, not an hour later', async () => {
  const shown = await sure(home('10', 10), home('1010', 11), stellar(['silent']).source, wait)
  const next = stellar([home('10', 11)])
  assert.equal((await sure(shown, home('1010', 12), next.source, wait)).coins[0]?.amount, '10')
  // Our server can't say that it was.
  const forged = { ...home('1010', 11), sure: { block: 11, at: NOW } }
  assert.equal((await sure(home('10', 10), forged, stellar(['silent']).source, wait)).sure, undefined)
})

test('Money from a link says whose it was, once Stellar has said so too', async () => {
  const link = { until: NOW + 86_400_000, address: 'GLINK', state: 'taken' as const }
  const now = home('35', 11, [{ ...row('b', '25'), who: 'GANA', link }, old])
  const paid = { ...came('b', 250_000_000n), from: 'GLINK' }
  const story: Story = {
    ...{ end: 'paid', coin: { id: 'native', code: 'XLM' }, amount: '25', by: 'GANA', link: link.until },
    ...{ to: 'GME', hash: 'b', from: 'x', at: NOW - 60_000 },
  }
  const first = async (s: Story | undefined, before = home('10', 10)) =>
    (await sure(before, now, stellar([now], [paid], 'silent', s).source, wait)).history?.rows[0]
  assert.deepEqual([(await first(story))?.who, (await first(story))?.link], ['GANA', link])
  // Our server may say anything. Only what Stellar shows gets a name.
  for (const other of [undefined, { ...story, to: 'GELSE' }, { ...story, hash: 'z' }]) {
    const r = await first(other)
    assert.deepEqual([r?.who, r?.link], ['GLINK', undefined])
  }
  assert.equal((await first({ ...story, by: 'GTRUE' }))?.who, 'GTRUE')
  // Our live line told of it first, with the address it came from. The next answer still finds the name.
  const live = home('35', 11, [{ ...row('b', '25'), id: 'live-b', who: 'GLINK', landed: NOW }, old])
  assert.equal((await first(story, live))?.who, 'GANA')
  // Once it's known it isn't asked again.
  const known = await sure(live, now, stellar([now], [paid], 'silent', story).source, wait)
  assert.equal((await first(undefined, known))?.who, 'GANA')
})

test('a swap our server made up isn’t in the list, and a real one stays without a sender', async () => {
  const gave = { coin: { id: 'native', code: 'XLM' }, amount: '1' }
  const { who: _, ...money } = row('b', '25')
  const swap: Row = { ...money, kind: 'swapped', gave }
  const now = home('10', 11, [swap, old])
  const none = stellar([home('10', 11)], [])
  assert.deepEqual((await sure(home('10', 10), now, none.source, wait)).history?.rows, [old])
  const real = stellar([home('10', 11)], [came('b', 250_000_000n)])
  const [first] = (await sure(home('10', 10), now, real.source, wait)).history?.rows ?? []
  assert.deepEqual(first, { ...swap, landed: NOW - 5_000 })
})
