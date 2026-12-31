import assert from 'node:assert/strict'
import { test } from 'node:test'
import { xdr } from '@stellar/stellar-sdk'
import { coinContract, guardCalls, newNumber, pocketAddress, type Tree } from '../chain/index.ts'
import { address, i128, list, struct, symbol } from '../chain/value.ts'
import { EXCHANGE, NETWORKS, NOETHER, POCKETS, USDC, ZENEX } from '../config/index.ts'
import type { Trade } from '../flow/action.ts'
import { pocketAt } from '../read/pocket.ts'
import { dollarsFor } from './check.ts'
import {
  endsAtBlend,
  freesAt,
  marketsFor,
  mayClosePart,
  mostFor,
  type Open,
  openStops,
  priceFor,
  stopWrong,
  tradeIn,
  tradeTree,
  wayLeft,
  withMore,
  wonAt,
  worthAt,
  wouldOpen,
} from './index.ts'

const D = (n: number) => BigInt(Math.round(n * 1e7))
const near = (is: bigint | undefined, want: number, by = 0.0005) =>
  assert.ok(
    is !== undefined && Math.abs(Number(is) / 1e7 - want) <= Math.abs(want) * by,
    `${is} isn’t ${want}`,
  )

const at = (p: Partial<Parameters<typeof wouldOpen>[0]> = {}) =>
  wouldOpen({ by: 'noether', on: 'BTC', long: true, times: 5, put: D(25), ...p }, D(50_000))

test('a long wins what the price rises, times what was picked, less what it cost to open', () => {
  const o = at()
  near(wonAt(o, D(50_500)), 25 * 5 * 0.01 - 0.0625)
  near(worthAt(o, D(50_000)), 25 - 0.0625)
  near(priceFor(o, D(5)), 50_000 * (1 + 5.0625 / 125))
})
test('a short wins what it falls', () => {
  const o = at({ long: false })
  near(wonAt(o, D(49_500)), 1.25 - 0.0625)
  near(priceFor(o, D(-5)), 50_000 * (1 + 4.9375 / 125))
})
test('Noether ends it when a fiftieth of its size is left', () => {
  const o = at()
  near(o.ends, 50_000 * (1 - 0.2 + 0.02 + 0.0005))
  near(worthAt(o, o.ends as bigint), 2.5)
  near(at({ long: false }).ends, 50_000 * (1 + 0.2 - 0.02 - 0.0005))
  // One without leverage has next to nowhere to end, and with a little more behind it, nowhere at all.
  const one = at({ times: 1 })
  near(one.ends, 50_000 * 0.0205, 0.01)
  assert.equal(withMore(one, D(5)).ends, undefined)
})
test('Blend ends it when what’s behind it no longer counts for what’s owed', () => {
  const blend = (long: boolean, times: number, counts: number) =>
    wouldOpen({ by: 'blend', on: 'XLM', long, times, put: D(100) }, D(0.1), counts)
  assert.equal(blend(true, 1, 0.7125).ends, undefined)
  near(blend(true, 2, 0.7125).ends, 0.1 * (0.5 / 0.7125))
  near(blend(false, 1, 0.7125).ends, 0.1 * 2 * 0.7125)
  near(blend(false, 2, 0.7125).ends, 0.1 * 1.5 * 0.7125)
  // What the page shows before anything is open, when nobody has read the pool yet.
  for (const [long, times] of [
    [true, 2],
    [false, 1],
    [false, 2],
  ] as const) {
    const shown = wouldOpen({ by: 'blend', on: 'XLM', long, times, put: D(100) }, D(0.1))
    assert.equal(shown.ends, blend(long, times, 0.7125).ends)
    const more = blend(long, times, 0.7125)
    assert.equal(withMore(more, D(10)).ends, withMore(more, D(10), 0.7125).ends)
  }
  assert.equal(endsAtBlend({ long: true, fixed: 0n, coins: D(10) }, 0.7), undefined)
})
test('Zenex takes a dollar, costs the same to open and to close, and ends at a hundredth of its size', () => {
  const p = { by: 'zenex', on: 'XLM', long: true, times: 10, put: D(1) } as const
  const o = wouldOpen(p, D(0.1))
  near(worthAt(o, D(0.1)), 1 - 0.014)
  near(wonAt(o, D(0.11)), 1 - 0.014)
  near(o.ends, 0.1 * (1 - 0.0986 + 0.01))
  near(worthAt(o, o.ends as bigint), 0.1, 0.001)
  near(wouldOpen({ ...p, long: false }, D(0.1)).ends, 0.1 * (1 + 0.0986 - 0.01))
  assert.equal(openStops(p, []), undefined)
  assert.equal(openStops({ ...p, put: D(0.99) }, []), 'too-little')
  assert.equal(openStops(p, [o]), 'open-already')
  // Two hundred dollars, or two thousand of size: whichever comes first.
  assert.deepEqual(
    [mostFor({ by: 'zenex', times: 2 }), mostFor({ by: 'zenex', times: 10 })],
    [D(200), D(200)],
  )
  assert.equal(openStops({ ...p, put: D(200.01) }, []), 'too-big')
  // A dollar of size has to be in both parts.
  assert.deepEqual([mayClosePart(o, 25), mayClosePart({ ...o, size: D(3.9) }, 25)], [true, false])
  near(freesAt(o, D(0.12), 50), 0.493)
  near(freesAt(o, D(0.095), 50), 0.243)
  // Another coin pays for all of it, and for a cent to close with.
  const way = { route: '', costs: '0', moves: 100 }
  const w = base({ by: 'zenex', puts: String(D(1)) })
  assert.deepEqual([dollarsFor(w), dollarsFor({ ...w, way })], [D(1.01), D(1.03)])
})
test('Lumens go ten times on Mainnet, and Bitcoin waits for Noether', () => {
  assert.deepEqual(
    marketsFor('mainnet', 'XLM').map((m) => [m.by, m.most]),
    [
      ['noether', 10],
      ['zenex', 10],
      ['blend', 2],
    ],
  )
  assert.equal(marketsFor('testnet', 'XLM')[0]?.by, 'noether')
})
test('the way to the end is told from where they came in', () => {
  const o = at() as Open & { ends: bigint }
  assert.equal(wayLeft(o, o.from), 1)
  near(BigInt(Math.round((wayLeft(o, (o.from + o.ends) / 2n) as number) * 1e7)), 0.5)
  assert.equal(wayLeft(o, o.ends - 1n), 0)
})
test('a stop stands between the price and the end, a profit on the other side', () => {
  const o = at()
  const now = D(50_000)
  assert.equal(stopWrong(o, 'stop', D(48_000), now), undefined)
  assert.equal(stopWrong(o, 'stop', D(50_100), now), 'past')
  assert.equal(stopWrong(o, 'stop', D(50_100), D(51_000)), 'side')
  assert.equal(stopWrong(o, 'stop', (o.ends as bigint) + 1n, now), 'end')
  assert.equal(stopWrong(o, 'profit', D(52_000), now), undefined)
  assert.equal(stopWrong(o, 'profit', D(49_000), now), 'past')
  const short = at({ long: false })
  assert.equal(stopWrong(short, 'stop', D(52_000), now), undefined)
  assert.equal(stopWrong(short, 'profit', D(48_000), now), undefined)
  assert.equal(stopWrong(short, 'stop', D(48_000), now), 'past')
})
test('at least ten dollars go in, and stay in when a part is closed', () => {
  const p = { by: 'noether', on: 'BTC', long: true, times: 2, put: D(10) } as const
  assert.equal(openStops(p, []), undefined)
  assert.equal(openStops({ ...p, put: D(9.99) }, []), 'too-little')
  assert.equal(openStops(p, [at({ long: false })]), 'open-already')
  assert.equal(openStops(p, [at()]), undefined)
  assert.equal(mayClosePart(at({ put: D(10) }), 50), false)
  assert.equal(mayClosePart(at({ put: D(10) }), 100), true)
  assert.equal(mayClosePart(at({ put: D(50) }), 50), true)
})

const net = NETWORKS.testnet
const [owner, guard, stranger] = [
  'GC3IQWP5ZBRG52WEH4I4ITXQDRW7V2R3VDNYQIROU6YGAY752C25RNNC',
  'CCBNPPR56ENZ6CRBISB3YEX3BNVUJVDIUF25PMUCJRVVQZ5CF632YSEJ',
  'CC3WCR4NJ7SPOTPWIQE4NDPBA2FQIHTY74SPNCKX3XZ7UYJNZR3EI2IZ',
] as const
const theirs = NOETHER.testnet as NonNullable<typeof NOETHER.testnet>
const signed = (on: string) =>
  struct({ asset: symbol(on), prices: list([i128(D(50_000))]), timestamp: xdr.ScVal.scvU64(1n) })
const zenex = ZENEX.testnet as NonNullable<typeof ZENEX.testnet>
const dollars = (by: Trade['by']) => ({ noether: theirs, zenex, blend: { coin: USDC.testnet } })[by].coin
const base = (p: Partial<Trade>): Trade => {
  const by = p.by ?? 'noether'
  const coin = { id: dollars(by), code: 'USDC' }
  return { ...{ kind: 'trade', does: 'open', by, on: 'BTC', long: true, times: 5, coin, amount: '0' }, ...p }
}
const way = (coin = theirs.coin) => {
  const pool = [address(coinContract('native', net.passphrase)), address(coinContract(coin, net.passphrase))]
  return list([list([list(pool), xdr.ScVal.scvBytes(new Uint8Array(32)), pool[1] as xdr.ScVal])]).toXdr(
    'base64',
  )
}
const priced = (w: Trade) => w.by === 'noether' && (w.does === 'open' || w.does === 'close')
const write = (w: Trade) =>
  tradeTree(net, { guard, owner, what: w, ...(priced(w) && { price: signed(w.on) }) }, newNumber(4_000_000))

const all: [string, Trade][] = [
  ['open', base({ puts: '250000000', amount: '250000000', worst: '505000000000' })],
  ['open a short', base({ on: 'SOL', long: false, puts: '250000000', amount: '250000000', worst: '1' })],
  [
    'open with Lumens',
    base({
      ...{
        coin: { id: 'native', code: 'XLM' },
        puts: '250000000',
        amount: '2400000000',
        worst: '505000000000',
      },
      way: { route: way(), costs: '2380000000', moves: 100 },
    }),
  ],
  ['add', base({ does: 'add', id: '22821', puts: '50000000', amount: '50000000' })],
  ['close all', base({ does: 'close', id: '22821', worst: '495000000000', least: '200000000' })],
  ['close a part', base({ does: 'close', id: '22821', size: '300000000', least: '60000000' })],
  [
    'set both',
    base({ does: 'set', id: '22821', stop: '480000000000', profit: '550000000000', off: ['7', '9'] }),
  ],
  ['follow', base({ does: 'set', id: '22821', follow: 150 })],
  ['take off', base({ does: 'set', off: ['7'] })],
]
for (const [name, what] of all)
  test(`Noether, ${name}: read back out of its own bytes`, () => {
    const said = tradeIn(net, owner, write(what))?.what
    assert.ok(said)
    const { does, id, puts, worst, least, size, stop, profit, follow, off } = what
    const same = { does, id, puts, worst, least, size, stop, profit, follow, off }
    for (const [k, v] of Object.entries(same))
      if (v !== undefined) assert.deepEqual(said[k as keyof Trade], v)
    if (does === 'open') assert.deepEqual([said.on, said.long, said.times], [what.on, what.long, what.times])
  })

const orders: [string, Trade][] = [
  ['open', { does: 'open', puts: '10000000', times: 10, worst: '1080000', until: 700 }],
  ['open a short', { does: 'open', long: false, puts: '15000001', times: 7, worst: '1', until: 700 }],
  ['add', { does: 'add', puts: '20000000', until: 700 }],
  ['close all', { does: 'close', until: 700 }],
  ['close a part of a short', { does: 'close', long: false, size: '50000000', frees: '4900000', until: 700 }],
  ['set both', { does: 'set', stop: '1000000', profit: '1200000', off: ['7', '9'] }],
  ['set one', { does: 'set', long: false, profit: '900000' }],
  ['take one off', { does: 'set', off: ['7'] }],
  ['take the money back', { does: 'undo', id: '3', least: '10000000' }],
].map(([name, p]) => [name as string, base({ by: 'zenex', on: 'XLM', ...(p as Partial<Trade>) })])
orders.push([
  'open with Lumens',
  base({
    ...{ by: 'zenex', on: 'XLM', puts: '10000000', times: 10, worst: '1080000', until: 700 },
    ...{ coin: { id: 'native', code: 'XLM' }, amount: '110000000' },
    way: { route: way(zenex.coin), costs: '100000000', moves: 100 },
  }),
])
for (const [name, what] of orders)
  test(`Zenex, ${name}: read back out of its own bytes`, () => {
    const said = tradeIn(net, owner, write(what))
    assert.ok(said)
    const { does, id, puts, worst, size, frees, stop, profit, off, until } = what
    const same = { does, id, puts, worst, size, frees, stop, profit, off, until }
    for (const [k, v] of Object.entries(same))
      if (v !== undefined) assert.deepEqual(said.what[k as keyof Trade], v, k)
    if (name !== 'take one off' && does !== 'undo') assert.equal(said.what.long, what.long)
    if (does === 'open') assert.equal(said.what.times, what.times)
  })
test('an order at Zenex says what it takes, and nothing beside it gets in', () => {
  const tree = write(base({ by: 'zenex', on: 'XLM', puts: '10000000', times: 10, worst: '1', until: 700 }))
  const [number, coins, calls] = tree.args as [xdr.ScVal, xdr.ScVal, xdr.ScVal]
  // A dollar more is taken from the wallet than the order names.
  const more = guardCalls(guard).run(
    newNumber(1),
    [{ coin: coinContract(zenex.coin, net.passphrase), take: 20_100_000n, least: 0n }],
    [],
  )
  assert.equal(tradeIn(net, owner, { ...tree, args: [number, more.args[1] as xdr.ScVal, calls] }), undefined)
  // The same order, for somebody else's position.
  const one = (calls.value as xdr.ScVal[])[0] as xdr.ScVal
  const [{ val } = { val: one }] = one.value as xdr.ScMapEntry[]
  const args = val.value as xdr.ScVal[]
  const other = struct({
    contract: address(zenex.market),
    function: symbol('create_order'),
    args: list([address(stranger), ...args.slice(1)]),
  })
  assert.equal(tradeIn(net, owner, { ...tree, args: [number, coins, list([other])] }), undefined)
  // Two orders in one, the second with money of the first.
  assert.equal(tradeIn(net, owner, { ...tree, args: [number, coins, list([one, one])] }), undefined)
})

test('nothing beside a trade gets in with it', () => {
  const tree = write(base({ puts: '250000000', amount: '250000000', worst: '505000000000' }))
  const [number, coins, calls] = tree.args as [xdr.ScVal, xdr.ScVal, xdr.ScVal]
  const pays: Tree = {
    ...{ contract: coinContract(theirs.coin, net.passphrase), function: 'transfer', inside: [] },
    args: [address(guard), address(stranger), i128(1n)],
  }
  const more = guardCalls(guard).run(newNumber(4_000_000), [], [pays]).args[2] as xdr.ScVal
  const both = xdr.ScVal.scvVec([
    ...((more.value as xdr.ScVal[]) ?? []),
    ...((calls.value as xdr.ScVal[]) ?? []),
  ])
  assert.equal(tradeIn(net, owner, { ...tree, args: [number, coins, both] }), undefined)
  // Somebody else's market with the same words.
  const other = { ...theirs }
  try {
    Object.assign(theirs, { router: stranger })
    assert.equal(tradeIn(net, owner, tree), undefined)
  } finally {
    Object.assign(theirs, other)
  }
})

test('our own contract: read back, and only at the one address that’s theirs', () => {
  const kept = POCKETS.testnet
  POCKETS.testnet = {
    ...{ at: 'CAIXRZYWAZRR3TFFEZKTXQZ72EYSNHJSPYOXVNIEJQCN36ZMHWXINDX4', coin: USDC.testnet },
    pool: 'CCGFVAHVN4XGY2SKWNCLBMIJ6EPT3FELLMIBQMVTC2DNVX3HPBA23OMU',
  }
  try {
    const own = { by: 'blend', on: 'XLM' } as const
    const some: Trade[] = [
      base({ ...own, times: 2, puts: '150000000', amount: '150000000', least: '2700000000', first: true }),
      base({ ...own, long: false, times: 1, puts: '100000000', amount: '100000000', least: '1' }),
      base({ ...own, does: 'add', id: '3', version: 2, puts: '50000000', amount: '50000000' }),
      base({ ...own, does: 'close', id: '3', version: 2, part: 25, least: '30000000' }),
      base({ ...own, does: 'close', id: '3', version: 2, part: 100, least: '1', brings: '40000000' }),
      base({ ...own, does: 'close', id: '3', long: false, version: 2, part: 100, least: '1', brings: '7' }),
      base({ ...own, does: 'set', id: '3', version: 2, stop: '900000', profit: '0', follow: 100 }),
    ]
    for (const what of some) {
      const tree = write(what)
      const said = tradeIn(net, owner, tree)?.what
      assert.ok(said, what.does)
      for (const k of [
        'does',
        'id',
        'version',
        'puts',
        'part',
        'least',
        'brings',
        'stop',
        'follow',
        'first',
      ] as const)
        if (what[k] !== undefined) assert.deepEqual(said[k], what[k], `${what.does}: ${k}`)
      // A loan is paid back in what was borrowed, and a short borrowed Lumens.
      const owed = coinContract(what.long ? USDC.testnet : 'native', net.passphrase)
      if (what.brings) assert.deepEqual(tradeIn(net, owner, tree)?.contracts, [owed])
      // The same trade under another owner's name would be in another contract.
      assert.equal(tradeIn(net, 'GBLPVMNJE6T3JE76PO62TN34GZJNUNXTKN3N5HZJZDHSUQCFTE2UCM2P', tree), undefined)
    }
  } finally {
    if (kept) POCKETS.testnet = kept
    else delete POCKETS.testnet
  }
  assert.ok(EXCHANGE.testnet.router)
})

test('both sums for the address of one agree', () => {
  const who = { pockets: stranger, owner, guard, passphrase: net.passphrase }
  assert.equal(pocketAt(who), pocketAddress(who))
  assert.equal(pocketAt({ ...who, number: 7 }), pocketAddress({ ...who, number: 7 }))
})
