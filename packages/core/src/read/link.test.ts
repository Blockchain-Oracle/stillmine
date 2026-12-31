/** Money sent by link, as Stellar's public record tells it to both people. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Address, StrKey } from '@stellar/stellar-sdk'
import { atMinute, LINK, minuteOf, NETWORKS } from '../config/index.ts'
import { keeps } from '../flow/action.ts'
import { fromUnits } from '../money.ts'
import { isPaid, recentPeople } from '../people/index.ts'
import { behindLink, read, type Story, story } from './helpers.ts'
import { asTheirs, type Operation, rowsFrom, toAsk } from './rows.ts'

const [BAYO, ADA, LINKED] = ['BAYO', 'ADA', 'LINKED']
const [OURS, THEIRS] = [7, 9].map((n) => StrKey.encodeContract(Buffer.alloc(32, n))) as [string, string]
const called = (contract: string) => new Address(contract).toScVal().toXdr('base64')
const until = minuteOf(Date.UTC(2027, 0, 3))
const coin = { asset_type: 'credit_alphanum4', asset_code: 'USDC', asset_issuer: 'CIRCLE' }
const native = { asset_type: 'native' }
const op = (hash: string, type: string, more: Partial<Operation> = {}): Operation => ({
  ...{ id: hash, paging_token: hash, type, transaction_hash: hash },
  created_at: '2026-12-27T12:00:00Z',
  ...more,
})
const sent = (extra = until, of: 'native' | 'USDC' = 'USDC') => {
  const both = { from: BAYO, to: LINKED }
  const bit = fromUnits(keeps(of === 'native' ? 'native' : 'x', extra))
  return op('sent', 'invoke_host_function', {
    source_account: 'CARRIER',
    asset_balance_changes: [
      { ...native, ...both, amount: bit },
      { ...(of === 'native' ? native : coin), ...both, amount: '20.0000000' },
    ],
    parameters: [{ value: '' }, { value: '' }, { value: btoa('\u0007'.repeat(16)) }],
  })
}
const memo = { memo: LINK.memo, memo_type: 'text', fee_charged: '300', fee_account: LINKED }
const taken = [
  op('taken', 'payment', { ...coin, from: LINKED, to: ADA, amount: '20.0000000', transaction: memo }),
  op('taken', 'change_trust', { source_account: LINKED }),
  op('taken', 'account_merge', { account: LINKED, into: BAYO }),
]
const home = [
  op('home', 'payment', { ...coin, from: LINKED, to: BAYO, amount: '20.0000000' }),
  op('home', 'account_merge', { account: LINKED, into: BAYO }),
]
const rows = (s: Story | undefined, ...o: Operation[]) =>
  rowsFrom(o, BAYO, { stories: new Map(s ? [[LINKED, s]] : []), links: new Map(), merged: new Map() })

test('while nobody has taken it, the sender’s row says when it goes back, and it isn’t half done', () => {
  const s = read([sent()], LINKED)
  assert.deepEqual([s?.end, s?.link, s?.by], ['open', atMinute(until), BAYO])
  const [r] = rows(s, sent())
  assert.deepEqual([r?.kind, r?.hash, r?.halfway], ['sent', 'sent', undefined])
  assert.deepEqual(r?.link, {
    ...{ until: atMinute(until), address: LINKED, number: '07'.repeat(16), state: 'open' },
  })
})

test('once it’s taken, it’s still one row, where it was sent', () => {
  const s = read([sent(), ...taken], LINKED)
  const all = rows(s, taken[2] as Operation, sent())
  assert.equal(all.length, 1)
  assert.deepEqual([all[0]?.hash, all[0]?.who, all[0]?.link?.state], ['sent', ADA, 'taken'])
  assert.equal(all[0]?.link?.over, Date.parse('2026-12-27T12:00:00Z'))
})

test('one that came home says so', () => {
  const [r, ...more] = rows(read([sent(), ...home], LINKED), ...home, sent())
  assert.deepEqual([r?.kind, r?.link?.state, more.length], ['back', 'back', 0])
})

test('whoever took it sees who sent it, and not our mark', () => {
  const [mine] = taken as [Operation]
  assert.deepEqual(toAsk([mine], ADA).links, [LINKED])
  const s = read([sent(), ...taken], LINKED) as Story
  const from = (links: [string, Story][]) =>
    rowsFrom([mine], ADA, { stories: new Map(), links: new Map(links), merged: new Map() })[0]
  assert.deepEqual([from([[LINKED, s]])?.who, from([[LINKED, s]])?.memo], [BAYO, undefined])
  assert.equal(from([[LINKED, s]])?.link?.state, 'taken')
  // Anyone can write those words. Then it's an ordinary payment, with a memo.
  assert.deepEqual([from([])?.who, from([])?.memo?.value, from([])?.link], [LINKED, LINK.memo, undefined])
})

test('a link’s key works in any program, so taking it in another way still counts as taken', () => {
  const ways: Partial<Operation>[] = [
    { type: 'payment', ...coin, from: LINKED, to: ADA, amount: '3.0000000' },
    { type: 'path_payment_strict_send', from: LINKED, to: ADA, amount: '19.0000000', ...native },
    { type: 'account_merge', account: LINKED, into: ADA },
    { type: 'create_account', funder: LINKED, account: ADA, starting_balance: '1.0000000' },
    {
      type: 'invoke_host_function',
      asset_balance_changes: [{ ...coin, from: LINKED, to: ADA, amount: '20.0' }],
    },
  ]
  for (const w of ways) {
    const s = read([sent(), op('odd', w.type ?? '', w)], LINKED)
    assert.deepEqual([s?.end, s?.to], ['paid', ADA], w.type)
  }
})

test('closing the address into the sender isn’t the money coming back', () => {
  const closes = op('end', 'account_merge', { account: LINKED, into: BAYO })
  const ways: [string, 'native' | 'USDC', Partial<Operation>[]][] = [
    ['put aside for themselves', 'USDC', [{ type: 'create_claimable_balance', source_account: LINKED }]],
    ['sold', 'native', [{ type: 'manage_sell_offer', source_account: LINKED }]],
    [
      'swapped for something worthless',
      'USDC',
      [
        {
          type: 'path_payment_strict_send',
          source_account: LINKED,
          from: LINKED,
          to: BAYO,
          ...native,
          amount: '0.1',
        },
      ],
    ],
    ['only some of it', 'USDC', [{ type: 'payment', ...coin, from: LINKED, to: BAYO, amount: '19.9999999' }]],
    ['nobody saw how', 'USDC', []],
  ]
  for (const [way, of, steps] of ways) {
    const s = read([sent(until, of), ...steps.map((w) => op('odd', w.type ?? '', w)), closes], LINKED)
    assert.deepEqual([s?.end, s?.to], ['paid', undefined], way)
  }
  // XLM comes home with the closing itself, and in parts is whole too.
  assert.equal(read([sent(until, 'native'), closes], LINKED)?.end, 'back')
  const half = { type: 'payment', ...coin, from: LINKED, to: BAYO, amount: '10.0000000' }
  assert.equal(read([sent(), op('a', 'payment', half)], LINKED)?.end, 'open')
  assert.equal(read([sent(), op('a', 'payment', half), op('b', 'payment', half)], LINKED)?.end, 'back')
})

test('whoever has a link can’t put its sender’s name on another payment', () => {
  const s = read([sent(), ...taken], LINKED) as Story
  const later = op('later', 'payment', {
    ...coin,
    from: LINKED,
    to: ADA,
    amount: '1.0000000',
    transaction: memo,
  })
  const from = (o: Operation, me: string) =>
    rowsFrom([o], me, { stories: new Map(), links: new Map([[LINKED, s]]), merged: new Map() })[0]
  assert.deepEqual([from(later, ADA)?.who, from(later, ADA)?.link], [LINKED, undefined])
  assert.equal(from({ ...later, to: 'MAL', transaction_hash: 'taken' }, 'MAL')?.who, LINKED)
  assert.equal(from(taken[0] as Operation, ADA)?.who, BAYO)
})

test('a payment with a memo is from whoever paid it, not from the address it passed through', () => {
  // Without a minute to go back in, it isn't a link: it's how our wallet writes a memo.
  const story = read([sent(0), ...taken], LINKED) as Story
  assert.equal(story.link, undefined)
  const words = { memo: 'Dinner on Friday', memo_type: 'text', fee_charged: '300', fee_account: 'CARRIER' }
  const [first] = taken as [Operation]
  const pays = { ...first, transaction: words }
  const from = (o: Operation, s: Story = story) =>
    rowsFrom([o], ADA, { stories: new Map(), links: new Map([[LINKED, s]]), merged: new Map() })[0]
  assert.deepEqual(toAsk([pays], ADA).links, [LINKED])
  assert.deepEqual(
    [from(pays)?.kind, from(pays)?.who, from(pays)?.memo?.value, from(pays)?.link],
    ['received', BAYO, 'Dinner on Friday', undefined],
  )
  // Another payment from there, or one its owner never filled it for, keeps the name Stellar gives it.
  assert.equal(from({ ...pays, transaction_hash: 'later' })?.who, LINKED)
  assert.equal(from(pays, { ...story, to: 'MAL' })?.who, LINKED)
  // Somebody who pays their own fee is who they say, so nobody is asked.
  assert.deepEqual(toAsk([{ ...pays, transaction: { ...words, fee_account: LINKED } }], ADA).links, [])
})

test('a speck from a stranger isn’t the money leaving', () => {
  const speck = op('speck', 'payment', { ...coin, from: 'THIEF', to: LINKED, amount: '0.0000001' })
  assert.equal(read([sent(), speck], LINKED)?.end, 'open')
})

test('a stranger who moves nothing from there isn’t who took it', () => {
  // Stellar lets anyone move nothing from anyone, so this one is a stranger writing their own address in.
  const nothing = op('nothing', 'invoke_host_function', {
    source_account: 'THIEF',
    asset_balance_changes: [{ ...coin, from: LINKED, to: 'THIEF', amount: '0.0000000' }],
  })
  assert.equal(read([sent(), nothing], LINKED)?.end, 'open')
  const s = read([sent(), nothing, ...taken], LINKED)
  assert.deepEqual([s?.end, s?.to, s?.hash], ['paid', ADA, 'taken'])
  assert.equal(read([sent(), nothing, ...home], LINKED)?.end, 'back')
})

test('only the guard that sent it can say that money waits there and comes back', () => {
  const by = (contract: string) => {
    const o = sent()
    return { ...o, parameters: [{ value: called(contract) }, ...(o.parameters?.slice(1) ?? [])] }
  }
  const row = (o: Operation) => asTheirs(rows(read([o], LINKED), o), OURS)[0]
  assert.deepEqual([row(by(OURS))?.link?.state, row(by(OURS))?.via], ['open', undefined])
  // Somebody who was let in to their coins once took these, and made it look the same.
  const theft = row(by(THEIRS))
  assert.deepEqual([theft?.kind, theft?.who, theft?.link, theft?.via], ['sent', LINKED, undefined, undefined])
})

test('no date on it means it was for an exchange, as before', () => {
  assert.equal(read([sent(0)], LINKED)?.link, undefined)
  assert.equal(read([sent(0, 'native')], LINKED)?.link, undefined)
  assert.equal(read([sent(until, 'native')], LINKED)?.link, atMinute(until))
  assert.ok(rows(read([sent(0)], LINKED), sent(0))[0]?.halfway)
})

test('whoever took a link isn’t somebody they know', () => {
  const [r] = rows(read([sent(), ...taken], LINKED), sent())
  assert.equal(r && isPaid(r), false)
  assert.deepEqual(recentPeople(r ? [r] : [], BAYO), [])
})

/** Stellar's public record, holding `all` for whoever is asked about, a page at a time. Says how often it was asked. */
async function recorded(all: Operation[] | undefined, work: () => Promise<void>, left = '0') {
  const real = globalThis.fetch
  let asked = 0
  globalThis.fetch = (async (url: string | URL | Request) => {
    asked++
    if (!String(url).includes('/operations'))
      return Response.json({
        ...{ sequence: '1', last_modified_ledger: 1, signers: [] },
        ...{ subentry_count: 1, num_sponsoring: 0, num_sponsored: 0 },
        balances: [
          { ...native, balance: '3.0' },
          { ...coin, balance: left },
        ],
      })
    const q = new URL(String(url)).searchParams
    const list = q.get('order') === 'desc' ? [...(all ?? [])].reverse() : (all ?? [])
    const after = q.get('cursor') ? list.findIndex((o) => o.paging_token === q.get('cursor')) + 1 : 0
    const records = list.slice(after, after + Number(q.get('limit')))
    return new Response(JSON.stringify({ _embedded: { records } }), { status: all ? 200 : 404 })
  }) as typeof fetch
  try {
    await work()
  } finally {
    globalThis.fetch = real
  }
  return asked
}
const speck = (n: number) =>
  op(`speck-${n}`, 'payment', { ...coin, from: 'THIEF', to: LINKED, amount: '0.0000001' })

test('thousands of specks don’t hide how it ended', async () => {
  const specks = Array.from({ length: 3_000 }, (_, n) => speck(n))
  await recorded([sent(), ...specks, ...taken], async () => {
    const s = await behindLink(NETWORKS.testnet, LINKED)
    assert.deepEqual([s?.end, s?.to], ['paid', ADA])
  })
})

test('specks can’t hide that somebody took it either', async () => {
  // Taken without closing the address, in the middle of more specks than we read.
  const specks = (from: number, n: number) => Array.from({ length: n }, (_, i) => speck(from + i))
  const all = [sent(), ...specks(0, 1_100), taken[0] as Operation, ...specks(2_000, 300)]
  const state = async (left: string) => {
    let end: string | undefined
    const address = `${LINKED}${left}`
    const there = JSON.parse(JSON.stringify(all).replaceAll(LINKED, address)) as Operation[]
    const look = async () => {
      end = (await behindLink(NETWORKS.testnet, address))?.end
    }
    await recorded(there, look, left)
    return end
  }
  assert.equal(await state('0.0000300'), 'paid')
  assert.equal(await state('20.0000300'), 'open')
})

test('a stranger who writes our words is looked up once, and one nobody has seen yet is looked up again', async () => {
  const look = async () => assert.equal(await behindLink(NETWORKS.testnet, 'THIEF'), undefined)
  const twice = async () => [await look(), await look()]
  assert.equal(await recorded(undefined, twice as () => Promise<never>), 2)
  const many = Array.from({ length: 1_000 }, (_, n) => speck(n))
  assert.equal(await recorded(many, twice as () => Promise<never>), 1)
})

test('one that a stranger opened first is still found once our money is there', async () => {
  const address = 'EARLY'
  const opened = op('opened', 'create_account', { account: address, funder: 'MAL', starting_balance: '1' })
  const ours = JSON.parse(JSON.stringify(sent()).replaceAll(LINKED, address)) as Operation
  const look = (list: Operation[], over: boolean, end?: string) =>
    recorded(list, async () =>
      assert.equal((await story(NETWORKS.testnet, address, BAYO, undefined, over))?.end, end),
    )
  await look([opened], false)
  await look([opened, ours], false, 'open')
  // One that was closed without ever being one of these is asked about once.
  const gone = async () =>
    assert.equal(await story(NETWORKS.testnet, 'GONE', BAYO, undefined, true), undefined)
  const closing = [op('m', 'account_merge', { account: 'GONE', into: BAYO })]
  assert.equal(await recorded(closing, async () => [await gone(), await gone()] as never), 1)
})
