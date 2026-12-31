/** Our server pays the fees, so it may only carry what a wallet really asks for. One case per thing it refuses. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  Account,
  Address,
  Asset,
  Keypair,
  nativeToScVal,
  Operation,
  SorobanDataBuilder,
  scValToNative,
  Transaction,
  TransactionBuilder,
  xdr,
} from '@stellar/stellar-sdk'
import { outTree } from '@stillmine/core/across'
import {
  type AccountState,
  accepts,
  appKey,
  approval,
  approvalNumber,
  asOwner,
  asset,
  closing,
  codeKey,
  coinContract,
  entry,
  guardAddress,
  guardCalls,
  handOver,
  hex,
  hostFunction,
  leaseEnd,
  ledgerKey,
  letsIn,
  lock,
  newNumber,
  openings,
  payment,
  type Stellar,
  signHome,
  strongKey,
  strongKeys,
  type Tree,
  withOldKey,
  withQuantumKey,
} from '@stillmine/core/chain'
import {
  EXCHANGE,
  GUARD_CODES,
  LEND,
  LINK,
  MOST_COINS,
  minuteOf,
  NETWORKS,
  NOETHER,
  RENEWALS,
  ROUNDS,
  THEIRS,
  USDC,
  ZENEX,
} from '@stillmine/core/config'
import { earnTree } from '@stillmine/core/earn'
import type { Bet, ByLink, Earn, Job, Out, Send, Swap, Trade } from '@stillmine/core/flow'
import { type Keys, nameOf } from '@stillmine/core/keys/derive'
import { sealingKey, signingKey } from '@stillmine/core/keys/sign'
import { betTree, roundCalls } from '@stillmine/core/rounds'
import { approveHelped } from '@stillmine/core/send'
import type { ChangePapers } from '@stillmine/core/server'
import { swapTree } from '@stillmine/core/swap'
import { tradeIn, tradeTree } from '@stillmine/core/trade'
import { agreedTo, costOf, known, NotAllowed, readAllow, readChange, readLock, readTidy } from './allowed.ts'

const net = NETWORKS.testnet
const NOW = 1_000
const at = (first: string) => guardAddress(net.factory, first.repeat(64), 0, net.passphrase)
const guard = at('a')
const stranger = at('b')
const [ownerKey, toKey] = [Keypair.random(), Keypair.random()]
const owner = ownerKey.publicKey()
const to = toKey.publicKey()
const device = (n: number): Keys => {
  const secret = new Uint8Array(32).fill(n)
  return { signing: signingKey(secret), sealing: sealingKey(secret) }
}
const [mine, thief] = [device(1), device(2)]
const coin = coinContract('native', net.passphrase)
const dollar = coinContract(USDC.testnet, net.passphrase)
/** The dollar the pool on Testnet lends. */
const lent = { id: LEND.testnet.borrows, code: 'USDC' }
const lentAt = coinContract(lent.id, net.passphrase)

/** Signed for real: an address with its own key, a guard with this device's. */
const job = (tree: Tree, by = guard, until = NOW + 24, keys = mine): Job => {
  const a = approval(by, tree, until)
  const old = [ownerKey, toKey].find((k) => k.publicKey() === by)
  const [number] = tree.args.map((x) => scValToNative(x) as { random?: Uint8Array })
  return {
    id: number?.random ? hex(number.random) : approvalNumber(a, net.passphrase),
    network: 'testnet',
    call: hostFunction(tree).toXdr('base64'),
    approvals: [
      (old ? withOldKey(a, old, net.passphrase) : withQuantumKey(a, keys, net.passphrase)).toXdr('base64'),
    ],
    proof: { by: 'mark', guard, made: NOW, random: '', until },
  }
}
const pays = (p = {}) => payment({ coin, guard, owner, to, amount: 1n, ...p })
const run = (...calls: Tree[]) => guardCalls(guard).run(newNumber(NOW), [], calls)
const read = (j: Job, asked: () => void = () => undefined) =>
  known(j, net, NOW, {
    of: async (g) => {
      asked()
      return g === guard ? { owner } : undefined
    },
    holds: async (g, key) => g === guard && key === nameOf(mine),
    open: async () => !off,
    coin: async (c) =>
      [
        coin,
        dollar,
        itsDollar,
        zenexDollar,
        lentAt,
        coinContract(LEND.testnet.reward, net.passphrase),
      ].includes(c),
  })
/** The wallet's old key, once it's locked. */
let off = false
/** For the reason the test is about, not because it wasn't signed. */
const forWhatItSays = (e: unknown) => e instanceof NotAllowed && !/signed|number|key of/.test(e.message)

test('a payment from the wallet’s own address is known', async () => {
  const k = await read(job(run(pays())))
  assert.deepEqual([k.kind, k.owner, k.coins], ['send', owner, [coin]])
})

const refused: [string, () => Job][] = [
  ['a guard we didn’t make', () => job(guardCalls(stranger).run(newNumber(NOW), [], [pays()]), stranger)],
  ['someone else’s money', () => job(run(pays({ owner: to })))],
  ['another guard’s permission', () => job(run(pays({ guard: stranger })))],
  ['a call that isn’t a payment', () => job(run({ ...pays(), function: 'approve' }))],
  ['nothing at all', () => job(run(pays({ amount: 0n })))],
  ['an action without calls', () => job(run())],
  ['more payments than a wallet makes at once', () => job(run(...Array.from({ length: 5 }, () => pays())))],
  [
    'coins taken for something else',
    () => job(guardCalls(guard).run(newNumber(NOW), [{ coin, take: 1n, least: 0n }], [pays()])),
  ],
  ['new code for the guard', () => job(guardCalls(guard).upgrade('0'.repeat(64)))],
  ['an approval by someone else', () => job(run(pays()), stranger)],
  ['an approval that lasts too long', () => job(run(pays()), guard, NOW + 500)],
  [
    'an end that isn’t the approval’s',
    () => ({ ...job(run(pays())), proof: { by: 'mark', guard, made: NOW, random: '', until: NOW } }),
  ],
  ['bytes that mean nothing', () => ({ ...job(run(pays())), call: 'AAAA' })],
]
for (const [what, make] of refused) test(`refuses ${what}`, () => assert.rejects(read(make()), forWhatItSays))

/** What the wallet itself makes, with one pool in its way. The exchange reads what's in there, and we only count them. */
/** One pool: what's in it, which one it is, and the coin that comes out. */
const pool = (out: string) =>
  xdr.ScVal.scvVec([xdr.ScVal.scvVec([]), xdr.ScVal.scvBytes(new Uint8Array(32)), new Address(out).toScVal()])
const through = (...coins: string[]) => xdr.ScVal.scvVec(coins.map(pool)).toXdr('base64')
const way = (pools: number, last = dollar) => through(...Array(pools).fill(last))
const swap: Swap = {
  ...{ kind: 'swap', coin: { id: 'native', code: 'XLM' }, into: { id: USDC.testnet, code: 'USDC' } },
  ...{ amount: '500', gets: '200', least: '198', moves: 100, route: way(1) },
}
const swaps = (p: Partial<Swap> = {}) => swapTree(net, { guard, what: { ...swap, ...p } }, newNumber(NOW))
test('a swap on the exchange we know is known, both ways', async () => {
  const k = await read(job(swaps()))
  assert.deepEqual([k.kind, k.owner, k.coins], ['swap', owner, [coin, dollar]])
  await read(job(swaps({ coin: swap.into, into: swap.coin, route: way(1, coin) })))
})
test('a swap that says how much they get is known too, and says the same in both places', async () => {
  const k = await read(job(swaps({ costs: '490' })))
  assert.deepEqual([k.kind, k.coins], ['swap', [coin, dollar]])
  const exactly = { function: 'swap_chained_strict_receive' }
  const [least, most] = [sum(198), sum(500)]
  await read(bent({ call: exactly, args: { 3: least, 4: most } }))
  for (const args of [
    { 3: most, 4: least },
    { 3: sum(197), 4: most },
    { 3: least, 4: sum(501) },
  ])
    await assert.rejects(read(bent({ call: exactly, args })), forWhatItSays)
})
const earn = (p: Partial<Earn> = {}) =>
  earnTree(
    net,
    { guard, what: { ...{ kind: 'earn', does: 'lend', coin: lent, amount: '500' }, ...p } as Earn },
    newNumber(NOW),
  )
const down = { coin: { id: 'native', code: 'XLM' }, amount: '900' }
test('everything the pool does for them is known', async () => {
  for (const does of ['lend', 'take-out', 'borrow', 'pay-back', 'put-down', 'take-back'] as const) {
    const k = await read(job(earn({ does })))
    assert.deepEqual([k.kind, k.owner, k.coins], ['earn', owner, [lentAt]])
  }
  await read(job(earn({ does: 'take-out', all: true })))
  assert.deepEqual((await read(job(earn({ does: 'borrow', down })))).coins, [coin, lentAt])
  const reward = { id: LEND.testnet.reward, code: 'BLND' }
  await read(job(earn({ does: 'collect', coin: reward, ids: [6, 7] })))
})
const out: Out = {
  ...{ kind: 'out', coin: { id: USDC.testnet, code: 'USDC' }, amount: '500000000', fee: '524800' },
  ...{ there: 'base', to: '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed' },
}
const leaves = (p: Partial<Out> = {}) => outTree(net, { guard, what: { ...out, ...p } }, newNumber(NOW))
test('dollars to another network are known, and only the way we send them', async () => {
  const k = await read(job(leaves()))
  assert.deepEqual([k.kind, k.owner, k.coins], ['out', owner, [dollar]])
  const [number, coins, calls] = leaves().args as [xdr.ScVal, xdr.ScVal, xdr.ScVal]
  const steps = (calls.type === 'scvVec' && calls.value) || []
  const holds = (more: xdr.ScVal[]): Tree => ({ ...leaves(), args: [number, coins, xdr.ScVal.scvVec(more)] })
  const [pay] = run(pays()).args.slice(2) as [xdr.ScVal]
  const beside = holds([...steps, ...((pay.type === 'scvVec' && pay.value) || [])])
  for (const t of [leaves({ fee: '0' }), leaves({ amount: '500000001' }), beside])
    await assert.rejects(read(job(t)), forWhatItSays)
})
/** The same loan, with one thing in it that isn't what it says. */
const bentLoan = (p: {
  call?: Partial<Tree>
  coins?: Coins
  more?: Tree[]
  asks?: (from: xdr.ScVal[]) => xdr.ScVal[]
}) => {
  const tree = earn({ does: 'borrow', down })
  const [number, coins, calls] = tree.args as [xdr.ScVal, xdr.ScVal, xdr.ScVal]
  const [first] = scValToNative(calls) as { contract: string; function: string }[]
  const args = (calls.type === 'scvVec' &&
    calls.value?.[0]?.type === 'scvMap' &&
    calls.value[0].value?.[0]?.val) as xdr.ScVal
  const call = { ...first, args: (args.type === 'scvVec' && args.value) || [], inside: [], ...p.call } as Tree
  if (p.asks) call.args = p.asks(call.args)
  const again = guardCalls(guard).run(newNumber(NOW), p.coins ?? [], [call, ...(p.more ?? [])])
  return job({
    ...again,
    args: [number, p.coins ? (again.args[1] as xdr.ScVal) : coins, again.args[2] as xdr.ScVal],
  })
}
const notLoans: [string, () => Job][] = [
  ['by another of the pool’s calls', () => bentLoan({ call: { function: 'flash_loan' } })],
  ['with a payment beside it', () => bentLoan({ more: [pays()] })],
  ['for somebody else’s loan', () => bentLoan({ asks: ([, ...rest]) => [who(stranger), ...rest] })],
  [
    'that hands it to somebody else',
    () => bentLoan({ asks: ([a, b, , d]) => [a, b, who(stranger), d] as xdr.ScVal[] }),
  ],
  [
    'that takes more than it puts down',
    () =>
      bentLoan({
        coins: [
          { coin, take: 901n, least: 0n },
          { coin: lentAt, take: 0n, least: 500n },
        ],
      }),
  ],
  [
    'that may bring less than it borrows',
    () =>
      bentLoan({
        coins: [
          { coin, take: 900n, least: 0n },
          { coin: lentAt, take: 0n, least: 1n },
        ],
      }),
  ],
  ['of nothing', () => job(earn({ amount: '0' }))],
  ['in a coin we don’t lend', () => job(earn({ coin: { id: USDC.testnet, code: 'USDC' } }))],
  ['that puts something down for lending', () => job(earn({ does: 'lend', down }))],
]
test('nothing else goes to the pool on our account', async () => {
  // The same pieces, unbent, are fine. So each of these is refused for its own bend.
  await read(bentLoan({}))
  for (const [what, make] of notLoans) await assert.rejects(read(make()), NotAllowed, what)
})
type Coins = Parameters<ReturnType<typeof guardCalls>['run']>[1]
const who = (a: string) => new Address(a).toScVal()
const sum = (n: number) => nativeToScVal(n, { type: 'u128' })
/** The same swap, with something else in what the guard is asked to do. */
const bent = (p: {
  coins?: (give: Coins[number], get: Coins[number]) => Coins
  call?: Partial<Tree>
  args?: Record<number, xdr.ScVal>
  more?: Tree[]
}) => {
  const args = [who(guard), xdr.ScVal.fromXdr(way(1), 'base64'), who(coin), sum(500), sum(198)]
  for (const [i, v] of Object.entries(p.args ?? {})) args[Number(i)] = v
  const [give, get] = [
    { coin, take: 500n, least: 0n },
    { coin: dollar, take: 0n, least: 198n },
  ]
  const call = { contract: EXCHANGE.testnet.router, function: 'swap_chained', args, inside: [], ...p.call }
  return job(
    guardCalls(guard).run(newNumber(NOW), p.coins?.(give, get) ?? [give, get], [call, ...(p.more ?? [])]),
  )
}
const notSwaps: [string, () => Job][] = [
  ['somewhere we don’t know', () => bent({ call: { contract: stranger } })],
  ['by another of the exchange’s calls', () => bent({ call: { function: 'deposit' } })],
  ['with a payment beside it', () => bent({ more: [pays()] })],
  ['for someone else', () => bent({ args: { 0: who(stranger) } })],
  ['of another coin than the one it takes', () => bent({ args: { 2: who(dollar) } })],
  ['of less than it takes', () => bent({ args: { 3: sum(499) } })],
  ['with a lower least at the exchange', () => bent({ args: { 4: sum(1) } })],
  ['with a word more', () => bent({ args: { 5: sum(1) } })],
  [
    'through more pools than we go',
    () => job(swaps({ route: way(Math.max(...EXCHANGE.testnet.pools) + 1) })),
  ],
  ['through none', () => job(swaps({ route: way(0) }))],
  ['that ends in another coin', () => job(swaps({ route: way(1, coin) }))],
  ['of a coin for itself', () => job(swaps({ into: swap.coin }))],
  ['of nothing', () => job(swaps({ amount: '0' }))],
  ['for at least nothing', () => job(swaps({ least: '0' }))],
  ['of a third coin', () => bent({ coins: (a, b) => [a, b, { coin: stranger, take: 1n, least: 0n }] })],
  ['that takes both', () => bent({ coins: (a, b) => [a, { ...b, take: 1n }] })],
  ['for a coin that isn’t one', () => bent({ coins: (a, b) => [a, { ...b, coin: stranger }] })],
  [
    'that says it goes on to an exchange',
    () => ({ ...job(swaps()), onward: { helper: to } as Job['onward'] }),
  ],
]
test('a swap through a coin that’s somebody’s own code isn’t paid for', async () => {
  await assert.rejects(
    read(job(swaps({ route: through(stranger, dollar) }))),
    (e) => e instanceof NotAllowed && e.code === 'no-route',
  )
  await read(job(swaps({ route: through(coin, dollar) })))
})
for (const [what, make] of notSwaps)
  test(`refuses a swap ${what}`, () => assert.rejects(read(make()), forWhatItSays))

const rounds = ROUNDS.testnet?.at as string
const round = { coin: 'BTC', minutes: 5, start: 1_798_640_400 } as const
const bet: Bet = {
  ...{ kind: 'bet', coin: { id: USDC.testnet, code: 'USDC' }, amount: '30', round, side: 'up', puts: '30' },
}
const inLumens: Partial<Bet> = {
  ...{ coin: { id: 'native', code: 'XLM' }, amount: '500' },
  way: { route: way(1), costs: '490', moves: 100 },
}
const betting = (p: Partial<Bet> = {}, whose = owner) =>
  betTree(net, { guard, owner: whose, what: { ...bet, ...p } }, newNumber(NOW))
test('a bet on a round is known, in dollars and in any other coin', async () => {
  for (const side of ['up', 'down'] as const) {
    const k = await read(job(betting({ side })))
    assert.deepEqual([k.kind, k.owner, k.coins], ['bet', owner, [dollar]])
  }
  const k = await read(job(betting(inLumens)))
  assert.deepEqual([k.kind, k.owner, k.coins], ['bet', owner, [coin, dollar]])
})
const signedPrice = (on: string) =>
  nativeToScVal(
    { asset: on, prices: [1n] },
    { type: { asset: ['symbol', 'symbol'], prices: ['symbol', 'i128'] } },
  )
const market = NOETHER.testnet as NonNullable<typeof NOETHER.testnet>
const itsDollar = coinContract(market.coin, net.passphrase)
const zenexDollar = coinContract(ZENEX.testnet?.coin ?? '', net.passphrase)
const trade: Trade = {
  ...{ kind: 'trade', does: 'open', by: 'noether', on: 'BTC', long: true, times: 5, worst: '1' },
  ...{ coin: { id: market.coin, code: 'USDC' }, amount: '100000000', puts: '100000000' },
}
const trading = (p: Partial<Trade> = {}) => {
  const what = { ...trade, ...p }
  const price = what.does === 'open' || what.does === 'close' ? signedPrice(what.on) : undefined
  return tradeTree(net, { guard, owner, what, ...(price && { price }) }, newNumber(NOW))
}
test('going long or short is known, and so is all that comes after', async () => {
  const all: Partial<Trade>[] = [
    {},
    { long: false, on: 'SOL' },
    { does: 'add', id: '7' },
    { does: 'close', id: '7', least: '1' },
    { does: 'close', id: '7', size: '100000000', least: '1' },
    { does: 'set', id: '7', stop: '5', off: ['3'] },
    { does: 'set', id: '7', follow: 100 },
  ]
  for (const p of all) {
    const k = await read(job(trading(p)))
    assert.deepEqual([k.kind, k.owner, k.coins], ['trade', owner, p.does === 'set' ? [] : [itsDollar]])
  }
})
test('an order at Zenex is known with everything that comes after it', async () => {
  const at = ZENEX.testnet as NonNullable<typeof ZENEX.testnet>
  const its = { by: 'zenex', on: 'XLM', coin: { id: at.coin, code: 'USDC' }, until: NOW + 36 } as const
  const all: Partial<Trade>[] = [
    { puts: '10000000', times: 10 },
    { does: 'add', puts: '10000000' },
    { does: 'close' },
    { does: 'close', size: '50000000', frees: '1' },
    { does: 'set', stop: '900000' },
    { does: 'undo', id: '3', least: '10000000' },
  ]
  for (const p of all) {
    const { worst: _, ...rest } = trade
    const what = { ...rest, puts: '0', ...its, ...p }
    const k = await read(job(tradeTree(net, { guard, owner, what }, newNumber(NOW))))
    assert.deepEqual([k.kind, k.owner, k.coins], ['trade', owner, [zenexDollar]], what.does)
  }
  const other: Tree = { contract: at.market, function: 'claim_credit', args: [], inside: [] }
  await assert.rejects(read(job(guardCalls(guard).run(newNumber(NOW), [], [other]))), forWhatItSays)
})
test('a dollar at Zenex can be paid in Lumens, on Testnet and on Mainnet', async () => {
  const lumens = { coin: { id: 'native', code: 'XLM' }, amount: '120000000' } as const
  const whole = { by: 'zenex', on: 'XLM', times: 10, puts: '10000000', until: NOW + 36 } as const
  for (const at of [NETWORKS.testnet, NETWORKS.mainnet]) {
    const its = coinContract(ZENEX[at.id]?.coin ?? '', at.passphrase)
    for (const does of ['open', 'add'] as const) {
      const buys = (last: string) => ({ route: way(1, last), costs: '110000000', moves: 100 })
      const what = { ...trade, ...whole, ...lumens, does, way: buys(its) }
      const tree = tradeTree(at, { guard, owner, what }, newNumber(NOW))
      const said = tradeIn(at, owner, tree)?.what
      assert.deepEqual(
        [said?.by, said?.does, said?.puts, said?.amount, said?.coin.id],
        ['zenex', does, whole.puts, lumens.amount, coinContract('native', at.passphrase)],
      )
      // Whatever is bought on the way has to be the market's own dollar.
      const elsewhere = { ...what, way: buys(stranger) }
      assert.equal(
        tradeIn(at, owner, tradeTree(at, { guard, owner, what: elsewhere }, newNumber(NOW))),
        undefined,
      )
      if (at.id !== 'testnet') continue
      const k = await read(job(tree))
      assert.deepEqual([k.kind, k.coins], ['trade', [coin, zenexDollar]])
    }
  }
})
test('nothing goes to a market beside a trade', async () => {
  const own = trading({ does: 'set', id: '7', stop: '5' })
  const [number, coins] = own.args as [xdr.ScVal, xdr.ScVal]
  const [, , calls] = guardCalls(guard).run(newNumber(NOW), [], [pays()]).args as xdr.ScVal[]
  const both = xdr.ScVal.scvVec([
    ...((calls?.value ?? []) as xdr.ScVal[]),
    ...((own.args[2]?.value ?? []) as xdr.ScVal[]),
  ])
  await read(job(own))
  await assert.rejects(read(job({ ...own, args: [number, coins, both] })), forWhatItSays)
  const other: Tree = { contract: market.market, function: 'withdraw', args: [], inside: [] }
  await assert.rejects(read(job(guardCalls(guard).run(newNumber(NOW), [], [other]))), forWhatItSays)
})
/** The same bet, with something else in what the guard is asked to do. */
const bentBet = (p: { on?: { up: bigint; down: bigint }; take?: bigint; who?: string; more?: Tree[] }) => {
  const { up, down } = p.on ?? { up: 30n, down: 0n }
  const one = roundCalls(rounds).bet(p.who ?? guard, round, { up, down }, owner)
  const coins = [{ coin: dollar, take: p.take ?? 30n, least: 0n }]
  return job(guardCalls(guard).run(newNumber(NOW), coins, [...(p.more ?? []), one]))
}
const viaPools = (route: string) => job(betting({ ...inLumens, way: { route, costs: '490', moves: 100 } }))
const notBets: [string, () => Job][] = [
  ['that pays somebody else', () => job(betting({}, to))],
  ['on both sides at once', () => bentBet({ on: { up: 30n, down: 30n }, take: 60n })],
  ['on neither side', () => bentBet({ on: { up: 0n, down: 0n } })],
  ['that takes more than it puts in', () => bentBet({ take: 31n })],
  ['for somebody else', () => bentBet({ who: stranger })],
  ['with a payment beside it', () => bentBet({ more: [pays()] })],
  ['of nothing', () => job(betting({ amount: '0', puts: '0' }))],
  ['on a round there isn’t', () => job(betting({ round: { ...round, start: round.start + 1 } }))],
  ['of a length there isn’t', () => job(betting({ round: { ...round, minutes: 7 } }))],
  ['that goes through none', () => viaPools(way(0))],
  ['that goes through more pools than we go', () => viaPools(way(Math.max(...EXCHANGE.testnet.pools) + 1))],
  ['that ends in another coin than dollars', () => viaPools(way(1, coin))],
]
test('nothing else goes to a round on our account', async () => {
  // The same pieces, unbent, are fine. So each of these is refused for its own bend.
  await read(bentBet({}))
  for (const [what, make] of notBets) await assert.rejects(read(make()), forWhatItSays, what)
  await assert.rejects(
    read(viaPools(through(stranger, dollar))),
    (e) => e instanceof NotAllowed && e.code === 'no-route',
  )
})

/** Sent by link the way a wallet does it, seven days from now unless said otherwise. */
const byLink = (id: string = USDC.testnet, minutes = 7 * 1_440) => {
  const link = minuteOf(Date.now()) + minutes
  const what: Send = { kind: 'send', coin: { id, code: '' }, amount: '50', to: '', link }
  return approveHelped(
    { network: net } as Stellar,
    { what, number: newNumber(NOW) },
    { guard, owner },
    mine,
    NOW,
  )
}
const other = (j: Job, link: Partial<ByLink>): Job => ({ ...j, link: { ...(j.link as ByLink), ...link } })

test('money by link is known, in XLM and in dollars', async () => {
  for (const id of ['native', USDC.testnet]) assert.equal((await read(byLink(id))).kind, 'send')
})

const twisted: [string, () => Job][] = [
  ['brought home a day early', () => ((j) => other(j, { until: (j.link?.until ?? 0) - 1_440 }))(byLink())],
  ['for less than it holds', () => other(byLink(), { amount: '49' })],
  ['with another address’s key', () => other(byLink(), { helper: to })],
  ['without a way home', () => other(byLink(), { papers: { back: [], give: [] } })],
  ['with papers of another payment', () => other(byLink(), { papers: byLink().link?.papers })],
  ['with papers for a block too soon', () => other(byLink(), { from: NOW - 5 })],
  ['that goes back before it can arrive', () => byLink('native', 1)],
  ['that waits longer than we keep it', () => byLink('native', LINK.longest + 200)],
  ['that says it’s for an exchange too', () => ({ ...byLink(), onward: { helper: to } as Job['onward'] })],
]
for (const [what, make] of twisted)
  test(`refuses a money link ${what}`, () => assert.rejects(read(make()), NotAllowed))

test('a money link’s papers are all by its own key, so our server can’t write one to anyone else', async () => {
  const j = byLink()
  const l = j.link as ByLink
  const theirs = signHome({ ...l, owner: to }, toKey, net.passphrase)
  await assert.rejects(read(other(j, { papers: theirs })), /isn’t signed/)
})

test('nobody can ask in someone else’s name, and trying doesn’t make us ask Stellar', async () => {
  const good = job(run(pays()))
  const bare = { ...good, approvals: [entry(approval(guard, run(pays()), NOW + 24)).toXdr('base64')] }
  // Really signed by them, but for another payment, or some time ago. Both are public on Stellar.
  const other = { ...job(run(pays({ amount: 5n }))), id: good.id, call: good.call }
  const old = job(run(pays()), guard, NOW - 1)
  const again = job(guardCalls(guard).renew(owner, [{ coin }], leaseEnd(NOW)), owner)
  const [front = '', back = ''] = [good.approvals[0]?.slice(0, 4_000), good.approvals[0]?.slice(4_004)]
  const spoiled = { ...good, approvals: [`${front}AAAA${back}`] }
  const twice = { ...again, id: 'e'.repeat(32) }
  for (const [what, j] of Object.entries({ bare, spoiled, other, old, twice })) {
    let asked = 0
    await assert.rejects(
      read(j, () => asked++),
      NotAllowed,
      what,
    )
    assert.equal(asked, 0, what)
  }
  // A real signature, by a key the wallet doesn't have.
  await assert.rejects(read(job(run(pays()), guard, NOW + 24, thief)), { code: 'key-removed' })
  await assert.rejects(read({ ...good, id: 'f'.repeat(32) }), /number/)
})

test('an old approval beside a fresh one counts for nothing, wherever it stands', async () => {
  const theirs = run(pays({ to: toKey.publicKey(), amount: 9n }))
  const made = job(theirs)
  const fresh = withOldKey(approval(to, theirs, NOW + 24), toKey, net.passphrase).toXdr('base64')
  const [old = ''] = job(run(pays()), guard, NOW - 1).approvals
  const [other = ''] = job(run(pays({ amount: 5n }))).approvals
  for (const approvals of [
    [fresh, old],
    [old, fresh],
    [fresh, other],
    [other, fresh],
    [fresh, fresh],
    [fresh],
  ])
    await assert.rejects(read({ ...made, approvals }), NotAllowed)
})
test('once an old key is off, what it signs doesn’t count', async () => {
  const again = job(guardCalls(guard).renew(owner, [{ coin }], leaseEnd(NOW)), owner)
  await read(again)
  off = true
  await assert.rejects(read(again), /switched off/)
  off = false
})
test('only coins on Stellar’s own system, and no room for padding', async () => {
  await assert.rejects(read(job(run(pays({ coin: stranger })))), /Not a coin/)
  const number = newNumber(NOW)
  const tree = guardCalls(guard).run(number, [], [pays()])
  const [first] = tree.args
  const fat = xdr.ScVal.scvMap([
    ...((first?.type === 'scvMap' && first.value) || []),
    new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol('zz'), val: xdr.ScVal.scvString('x'.repeat(9_000)) }),
  ])
  await assert.rejects(read(job({ ...tree, args: [fat, ...tree.args.slice(1)] })), /action number/)
})

test('the old key can give a guard its permissions again, and nobody else can', async () => {
  const again = (o: string) => guardCalls(guard).renew(o, [{ coin }], leaseEnd(NOW))
  const k = await read(job(again(owner), owner))
  assert.deepEqual([k.kind, k.owner, k.gives], ['renew', owner, 1])
  await assert.rejects(read(job(again(owner))), NotAllowed)
  await assert.rejects(read(job(again(to), to)), NotAllowed)
})

test('permissions are only for real coins, and no more than a wallet can hold', async () => {
  const gives = (coins: string[]) =>
    job(
      guardCalls(guard).renew(
        owner,
        coins.map((c) => ({ coin: c })),
        leaseEnd(NOW),
      ),
      owner,
    )
  assert.equal((await read(gives(Array(MOST_COINS).fill(coin)))).gives, MOST_COINS)
  await assert.rejects(read(gives(Array(MOST_COINS + 1).fill(coin))), /Too many/)
  await assert.rejects(read(gives([coin, stranger])), /Not a coin/)
})

/** A real last act of an old key, with nothing sent anywhere. */
const old = Keypair.random()
const me = old.publicKey()
const on: AccountState = {
  sequence: 7n,
  oldKey: 1,
  thresholds: [0, 0, 0],
  signers: [],
  xlm: 0n,
  offered: 0n,
  things: 0,
}
const APART = 1_000
const instance = (c: string) => ledgerKey(c, xdr.ScVal.scvLedgerKeyContractInstance(), 'persistent')
const waits = (
  i: number,
  from = me,
  by = guard,
  name: 'renew' | 'upgrade' = 'renew',
  {
    start = NOW + (i + 1) * APART,
    more = [],
    coins = 1,
  }: { start?: number; more?: xdr.LedgerKey[]; coins?: number } = {},
) => {
  const calls = guardCalls(by)
  const call =
    name === 'renew' ? calls.renew(from, Array(coins).fill({ coin }), NOW + i) : calls.upgrade('0'.repeat(64))
  return new TransactionBuilder(new Account(from, String(8 + i)), {
    fee: '100',
    networkPassphrase: net.passphrase,
  })
    .addOperation(Operation.invokeHostFunction({ func: hostFunction(call), auth: [asOwner(call)] }))
    .setSorobanData(new SorobanDataBuilder().setReadOnly([instance(by), instance(coin), ...more]).build())
    .setLedgerbounds(start, 0)
    .setTimeout(0)
    .build()
}
const four = Array.from({ length: RENEWALS }, (_, i) => waits(i))
const last = (renewals: Transaction[], sign: Keypair | undefined = old) => {
  const ways = openings(me, 8n, new Uint8Array(32), net.passphrase)
  const t = lock({ owner: me, number: 8n, renewals, ways, accept: [], passphrase: net.passphrase })
  if (sign) t.sign(sign)
  return t.toXdr()
}
const hands = (l: string, renewals: Transaction[], account = on, g = guard) =>
  readLock(
    { guard: g, owner: me, lock: l, renewals: renewals.map((r) => r.toXdr()) },
    account,
    net.passphrase,
    { apart: APART, newest: NOW },
  )

test('the old key’s own last act is taken, with its four renewals', () =>
  assert.equal(hands(last(four), four).renewals.length, RENEWALS))

const unsigned = (() => {
  const t = TransactionBuilder.fromXDR(last(four), net.passphrase) as Transaction
  t.signatures.length = 0
  return t.toXdr()
})()
const others = Array.from({ length: RENEWALS }, (_, i) => waits(i + 10))
const upgrades = Array.from({ length: RENEWALS }, (_, i) => waits(i, me, guard, 'upgrade'))
const elsewhere = Array.from({ length: RENEWALS }, (_, i) => waits(i, me, stranger))
const each = (more: (i: number) => { start?: number; more?: xdr.LedgerKey[] }) =>
  Array.from({ length: RENEWALS }, (_, i) => waits(i, me, guard, 'renew', more(i)))
const wakes = each(() => ({ more: [instance(stranger)] }))
const wakesCode = each(() => ({ more: [codeKey('7'.repeat(64))] }))
const rushed = each((i) => ({ start: NOW + i }))
const dayless = each((i) => ({ start: i * APART }))
const early = each((i) => ({ start: NOW + i * APART }))
const crowded = Array.from({ length: RENEWALS }, (_, i) =>
  waits(i, me, guard, 'renew', { coins: MOST_COINS + 1 }),
)
const refusedLocks: [string, () => unknown][] = [
  ['nobody signed', () => hands(unsigned, four)],
  ['a stranger signed', () => hands(last(four, Keypair.random()), four)],
  ['comes after the key is already off', () => hands(last(four), four, { ...on, oldKey: 0 })],
  ['brings renewals it never agreed to', () => hands(last(four), others)],
  ['is missing a renewal', () => hands(last(four), four.slice(1))],
  ['repeats one renewal', () => hands(last(four), Array(RENEWALS).fill(four[0]))],
  ['agrees to something that isn’t a renewal', () => hands(last(upgrades), upgrades)],
  ['renews another guard', () => hands(last(elsewhere), elsewhere)],
]
for (const [what, make] of refusedLocks)
  test(`refuses a last act that ${what}`, () => assert.throws(make, NotAllowed))

for (const [what, list, why] of [
  ['has us wake a stranger’s contract', wakes, /something else/],
  ['has us wake a stranger’s code', wakesCode, /something else/],
  ['makes every renewal due at once', rushed, /too soon/],
  ['has a renewal with no day', dayless, /too soon/],
  ['has a renewal that’s due today', early, /too soon/],
  ['names more coins than a wallet can hold', crowded, /Too many/],
] as const)
  test(`refuses a last act that ${what}`, () => assert.throws(() => hands(last(list), list), why))

test('refuses a last act that leaves another key on', () => {
  const other = Keypair.random()
  const id = hex(other.rawPublicKey())
  assert.throws(
    () => hands(last(four), four, { ...on, signers: [{ kind: 'key', id, weight: 1 }] }),
    /Another key/,
  )
  const t = TransactionBuilder.fromXDR(last(four), net.passphrase) as Transaction
  const adds = new TransactionBuilder(new Account(me, '7'), {
    fee: '1000',
    networkPassphrase: net.passphrase,
  }).addOperation(Operation.setOptions({ signer: { ed25519PublicKey: other.publicKey(), weight: 1 } }))
  for (const o of (t.toEnvelope().value as { tx: xdr.Transaction }).tx.operations) adds.addOperation(o)
  const both = adds.setTimeout(60).build()
  both.sign(old)
  assert.throws(() => hands(both.toXdr(), four), /somebody else in/)
  // Off, and then on again.
  const back = new TransactionBuilder(new Account(me, '7'), {
    fee: '1000',
    networkPassphrase: net.passphrase,
  })
  for (const o of (t.toEnvelope().value as { tx: xdr.Transaction }).tx.operations) back.addOperation(o)
  const on_ = back
    .addOperation(Operation.setOptions({ masterWeight: 1 }))
    .setTimeout(60)
    .build()
  on_.sign(old)
  assert.throws(() => hands(on_.toXdr(), four), /on again/)
})

/** A real change of a locked wallet: a coin added, with everything signed the way the app signs it. */
const secret = new Uint8Array(32).fill(3)
const ways = openings(me, 8n, secret, net.passphrase)
const locked: AccountState = {
  sequence: 8n,
  oldKey: 0,
  thresholds: [1, 1, 2],
  signers: [ways.first, ways.spare].map((t) => ({ kind: 'approved', id: hex(t.hash()), weight: 2 })),
  xlm: 100_000_000n,
  offered: 0n,
  things: 6,
}
const during = { owner: me, ways, secret, account: locked, passphrase: net.passphrase }
const next = openings(me, 1_200n, new Uint8Array(32).fill(4), net.passphrase)
const added = accepts({ ...during, at: 0, coin: asset(USDC.testnet) })
const whole = (p: Partial<ChangePapers> = {}): ChangePapers => ({
  guard,
  opening: ways.first.toXdr(),
  spare: ways.spare.toXdr(),
  middle: [added.toXdr()],
  closing: closing({ ...during, renewals: four, next }).toXdr(),
  renewals: four.map((r) => r.toXdr()),
  ...p,
})
const takes = (p?: Partial<ChangePapers>, account = locked) => {
  const r = readChange(whole(p), me, net.passphrase, { apart: APART, newest: NOW })
  agreedTo(r, account)
  return r
}
/** Something the one-time key signed, that isn't what a change is made of. */
const signs = (build: (t: TransactionBuilder) => unknown, key: Keypair, number = 200n) => {
  const t = new TransactionBuilder(new Account(me, number.toString()), {
    fee: '100',
    networkPassphrase: net.passphrase,
  }).setTimeout(0)
  build(t)
  const built = t.build()
  built.sign(key)
  return built.toXdr()
}
const pay1 = Operation.payment({ destination: to, asset: asset('native'), amount: '1' })

test('a whole change is taken, and says what the account shows after it', () => {
  const r = takes()
  assert.deepEqual(
    r.strong,
    strongKeys(secret).map((k) => hex(k.rawPublicKey())),
  )
  assert.deepEqual(
    r.after,
    [...four, next.first, next.spare].map((t) => hex(t.hash())),
  )
})
test('an account left open can be closed without a way in', () => {
  for (const k of strongKeys(secret)) {
    const open = [{ kind: 'key' as const, id: hex(k.rawPublicKey()), weight: 2 }]
    takes({ opening: undefined, spare: undefined }, { ...locked, signers: open })
  }
})
test('a wallet whose old key somebody turned back on can still be closed', () =>
  assert.ok(takes({}, { ...locked, oldKey: 1 })))
test('someone leaving is let go, with one key and nothing left waiting', () => {
  const r = takes({ closing: handOver({ ...during, to }).toXdr(), renewals: [] })
  assert.equal(r.after.length, 1)
  assert.deepEqual(r.releases, [])
})

/** One call the address signed with both one-time keys. */
const called = (call: Tree, keys = strongKeys(secret), number = '200') => {
  const t = new TransactionBuilder(new Account(me, number), { fee: '100', networkPassphrase: net.passphrase })
    .addOperation(Operation.invokeHostFunction({ func: hostFunction(call), auth: [asOwner(call)] }))
    .setTimeout(0)
    .build()
  for (const k of keys) t.sign(k)
  return t.toXdr()
}
const calls = guardCalls(guard)
const allows = (spender: string, amount: bigint) => ({
  contract: coin,
  function: 'approve',
  args: [
    new Address(me).toScVal(),
    new Address(spender).toScVal(),
    nativeToScVal(amount, { type: 'i128' }),
    nativeToScVal(0, { type: 'u32' }),
  ],
  inside: [],
})
test('someone leaving takes back what our guard may move, and it says which coins', () => {
  const middle = [called(calls.release(me, [{ coin }]))]
  const r = takes({ closing: handOver({ ...during, to }).toXdr(), renewals: [], middle })
  assert.deepEqual(r.releases, [coin])
  assert.equal(r.middle[0]?.releases, true)
})
test('a stranger’s permission may be ended on the way', () =>
  assert.equal(takes({ middle: [called(allows(stranger, 0n))] }).middle.length, 1))
/** Collectibles: the one that's sent, and the collection's permission for it. */
const stones = stranger
const number = (n: number) => nativeToScVal(n, { type: 'u32' })
const gives = (from: string, by = guard, id: xdr.ScVal = number(0)) => ({
  ...{ contract: stones, function: 'transfer_from', inside: [] },
  args: [new Address(by).toScVal(), new Address(from).toScVal(), new Address(to).toScVal(), id],
})
const own = (from = guard, id: xdr.ScVal = number(7)) => ({
  ...{ contract: stones, function: 'transfer', inside: [] },
  args: [new Address(from).toScVal(), new Address(to).toScVal(), id],
})
test('one collectible goes out, even number 0, from them or from their guard', async () => {
  for (const call of [gives(owner), own()]) {
    const k = await read(job(run(call)))
    assert.deepEqual([k.kind, k.coins], ['send', []])
  }
})
for (const [what, ...list] of [
  ['someone else’s collectible', gives(to)],
  ['another guard’s collectible', own(stranger)],
  ['a collectible sent by another guard', gives(owner, stranger)],
  ['two collectibles at once', gives(owner), own()],
  ['a collectible hidden behind a payment', pays(), gives(owner)],
  ['a permission dressed as a collectible', { ...own(), function: 'approve' }],
] as [string, ...Tree[]][])
  test(`refuses ${what}`, () => assert.rejects(read(job(run(...list))), forWhatItSays))

const lets = (by = guard, until = 9_000, from = me) => ({
  ...{ contract: stones, function: 'approve_for_all', inside: [] },
  args: [new Address(from).toScVal(), new Address(by).toScVal(), number(until)],
})
test('one collection may let our guard send, and only our guard', () => {
  assert.equal(takes({ middle: [called(lets())] }).middle.length, 1)
  assert.throws(() => takes({ middle: [called(lets(stranger))] }), NotAllowed)
  assert.throws(() => takes({ middle: [called(lets()), called(lets(), undefined, '201')] }), NotAllowed)
  assert.throws(() => takes({ middle: [dear(called(lets()), 9_000_000n)] }), NotAllowed)
})
test('any collection’s permission may be taken back', () =>
  assert.equal(
    takes({ middle: [called(lets(guard, 0)), called(lets(stranger, 0), undefined, '201')] }).middle.length,
    2,
  ))

/** What a contract may use, as written inside. The fee beside it can say anything. */
const dear = (envelope: string, resourceFee: bigint, fee = '100') => {
  const t = new Transaction(envelope, net.passphrase)
  const { tx } = t.toEnvelope().value as { tx: xdr.Transaction }
  const data = new SorobanDataBuilder().setResourceFee(resourceFee).build()
  const again = new Transaction(
    xdr.TransactionEnvelope.envelopeTypeTx(
      new xdr.TransactionV1Envelope({
        tx: new xdr.Transaction({ ...tx, fee: Number(fee), ext: xdr.TransactionExt.sorobanData(data) }),
        signatures: [],
      }),
    ).toXdr('base64'),
    net.passphrase,
  )
  for (const k of strongKeys(secret)) again.sign(k)
  return again.toXdr()
}
test('what a step may cost is read inside it, not from the fee beside it', () => {
  const ends = (cost: bigint, fee?: string) => dear(called(allows(stranger, 0n)), cost, fee)
  assert.equal(takes({ middle: [ends(1_000_000n)] }).middle.length, 1)
  assert.throws(() => takes({ middle: [ends(10_000_000n)] }), NotAllowed)
  assert.throws(() => takes({ middle: [ends(-1n)] }), NotAllowed)
  assert.throws(() => takes({ middle: [ends(0n, '9000000')] }), NotAllowed)
  assert.throws(
    () => takes({ middle: [dear(called(calls.renew(me, [{ coin }], NOW)), 80_000_000n)] }),
    /much/,
  )
})
test('a change is priced with all its steps together', () => {
  const plain = costOf(takes())
  assert.ok(plain < 5_000_000n, `an everyday change is held at ${Number(plain) / 1e7} XLM`)
  const many = Array.from({ length: 23 }, (_, i) =>
    dear(called(allows(stranger, 0n), strongKeys(secret), String(200 + i)), 1_600_000n),
  )
  assert.ok(costOf(takes({ middle: many })) >= 23n * 1_600_000n)
})
test('a renewal somebody signed is kept without the signature', () => {
  const spoiled = four.map((r) => {
    const t = new Transaction(r.toXdr(), net.passphrase)
    t.sign(Keypair.random())
    return t.toXdr()
  })
  const { renewals } = takes({ renewals: spoiled })
  assert.deepEqual(
    renewals.map((r) => r.transaction.toXdr()),
    four.map((r) => r.toXdr()),
  )
})
test('giving permission once is what a change does', () =>
  assert.equal(takes({ middle: [called(calls.renew(me, [{ coin }], NOW))] }).middle.length, 1))

/** Open for another site: the weak key comes in, and the closing takes it out again. */
const weak = (t: TransactionBuilder, weight = 1, key = appKey(secret).publicKey()) =>
  t.addOperation(Operation.setOptions({ signer: { ed25519PublicKey: key, weight } }))
const both = (build: (t: TransactionBuilder) => unknown) => {
  const t = new Transaction(signs(build, strongKey(secret, 'first')), net.passphrase)
  t.sign(strongKey(secret, 'spare'))
  return t.toXdr()
}
test('an address may be opened for another site, with a key that can’t change it', () => {
  const r = takes({ middle: [letsIn({ ...during, at: 0 }).toXdr()] })
  assert.equal(r.visit, hex(appKey(secret).rawPublicKey()))
  assert.equal(takes({ middle: [both((t) => weak(t))] }).visit, r.visit)
  assert.equal(takes().visit, undefined)
})
for (const [what, build] of [
  ['can change the address', (t: TransactionBuilder) => weak(t, 2)],
  ['nobody takes out again', (t: TransactionBuilder) => weak(t, 1, Keypair.random().publicKey())],
  ['comes in with somebody else', (t: TransactionBuilder) => weak(weak(t), 1, to)],
  [
    'comes in while the limits move',
    (t: TransactionBuilder) =>
      t.addOperation(
        Operation.setOptions({
          signer: { ed25519PublicKey: appKey(secret).publicKey(), weight: 1 },
          highThreshold: 1,
        }),
      ),
  ],
] as [string, (t: TransactionBuilder) => unknown][])
  test(`refuses a visit with a key that ${what}`, () =>
    assert.throws(() => takes({ middle: [both(build)] }), NotAllowed))
test('refuses a visit by someone who’s leaving', () =>
  assert.throws(
    () =>
      takes({
        closing: handOver({ ...during, to }).toXdr(),
        renewals: [],
        middle: [letsIn({ ...during, at: 0 }).toXdr()],
      }),
    NotAllowed,
  ))

const stolen = new Uint8Array(32).fill(9)
const theirs = openings(me, 8n, stolen, net.passphrase)
const refusedChanges: [string, () => unknown][] = [
  [
    'opens with a key the account never agreed to',
    () =>
      takes({
        opening: theirs.first.toXdr(),
        spare: theirs.spare.toXdr(),
        middle: [],
        closing: closing({ ...during, ways: theirs, secret: stolen, renewals: four, next }).toXdr(),
      }),
  ],
  ['mixes two ways in', () => takes({ spare: theirs.spare.toXdr() })],
  [
    'has an end nobody signed',
    () => takes({ closing: closing({ ...during, secret: stolen, renewals: four, next }).toXdr() }),
  ],
  ['forgets a renewal', () => takes({ renewals: four.slice(1).map((r) => r.toXdr()) })],
  ['repeats a renewal', () => takes({ renewals: Array(RENEWALS).fill(four[0]?.toXdr()) })],
  ['renews another guard', () => takes({ renewals: elsewhere.map((r) => r.toXdr()) })],
  [
    'leaves one way back in',
    () =>
      takes({
        closing: closing({
          ...during,
          renewals: four,
          next: { first: next.first, spare: next.first },
        }).toXdr(),
      }),
  ],
  [
    'moves money in the middle',
    () => takes({ middle: [signs((t) => t.addOperation(pay1), appKey(secret))] }),
  ],
  [
    'has a step nobody signed',
    () =>
      takes({
        middle: [
          signs(
            (t) => t.addOperation(Operation.changeTrust({ asset: asset(USDC.testnet) })),
            Keypair.random(),
          ),
        ],
      }),
  ],
  [
    'moves money at the end',
    () => takes({ closing: signs((t) => t.addOperation(pay1), strongKey(secret, 'first'), 1_200n) }),
  ],
  [
    'would leave the old key on',
    () => {
      const t = new Transaction(whole().closing, net.passphrase)
      const kept = t.toEnvelope()
      const { tx } = kept.value as { tx: xdr.Transaction }
      const operations = tx.operations.filter((o) => {
        const b = o.body
        return b.type !== 'setOptions' || b.value.masterWeight === undefined || b.value.masterWeight === null
      })
      const cut = new xdr.Transaction({ ...tx, operations })
      const again = new Transaction(
        xdr.TransactionEnvelope.envelopeTypeTx(
          new xdr.TransactionV1Envelope({ tx: cut, signatures: [] }),
        ).toXdr('base64'),
        net.passphrase,
      )
      for (const k of strongKeys(secret)) again.sign(k)
      takes({ closing: again.toXdr() })
    },
  ],
  ['gives a stranger a permission', () => takes({ middle: [called(allows(stranger, 1n))] })],
  ['takes our permissions back and stays', () => takes({ middle: [called(calls.release(me, [{ coin }]))] })],
  [
    'has a step that only works through one of the two ways in',
    () => takes({ middle: [called(allows(stranger, 0n), strongKeys(secret).slice(0, 1))] }),
  ],
  ['is another address’s', () => readChange(whole(), to, net.passphrase, { apart: APART, newest: NOW })],
  [
    'has a renewal from long ago',
    () => readChange(whole(), me, net.passphrase, { apart: APART, newest: NOW + 3 * APART }),
  ],
  ['comes after the way in is used up', () => takes({}, { ...locked, signers: [] })],
  ['can’t be read', () => takes({ closing: 'AAAA' })],
]
for (const [what, make] of refusedChanges)
  test(`refuses a change that ${what}`, () => assert.throws(make, NotAllowed))
test('refuses a change that gives permission twice', () => {
  const give = (number: string) => called(calls.renew(me, [{ coin }], NOW), strongKeys(secret), number)
  assert.throws(() => takes({ middle: [give('200'), give('201')] }), /twice/)
})

/* ---- A yes given in the address's own wallet: a whole transaction of its own, whose fee we pay ---- */

/** Any safe will do: the contract judges that, not our server. */
const anySafe = nativeToScVal('safe')
const protects = (p: { owner?: string; coins?: string[] } = {}) =>
  guardCalls(guard).protect({
    owner: p.owner ?? owner,
    grants: (p.coins ?? [coin]).map((c) => ({ coin: c })),
    until: leaseEnd(NOW),
    safe: anySafe,
    me: { key: new Uint8Array(32), to: mine.sealing.publicKey },
    others: [],
  })
interface Given {
  tree?: Tree
  /** What the address itself agrees to by sending it. */
  own?: Tree[]
  /** What the new key agreed to. */
  byKey?: Tree[]
  keys?: Keys
  until?: number
  seconds?: number
  from?: Keypair
  signers?: Keypair[]
  more?: xdr.Operation[]
  /** What it says it touches, on top of the guard, its code and the coin. */
  touches?: xdr.LedgerKey[]
}
const thingOf = (
  contract: string,
  key: xdr.ScVal = xdr.ScVal.scvLedgerKeyContractInstance(),
  lasting = true,
) =>
  xdr.LedgerKey.contractData(
    new xdr.LedgerKeyContractData({
      contract: new Address(contract).toScAddress(),
      key,
      durability: lasting ? xdr.ContractDataDurability.persistent : xdr.ContractDataDurability.temporary,
    }),
  )
const given = (p: Given = {}) => {
  const { guard: theirCall, owner: inside } = protects()
  const {
    tree = theirCall,
    own = [inside],
    byKey = [theirCall],
    keys = mine,
    until = NOW + THEIRS.blocks,
  } = p
  const from = p.from ?? ownerKey
  const auth = [
    ...byKey.map((t) => withQuantumKey(approval(guard, t, until), keys, net.passphrase)),
    ...own.map(asOwner),
  ]
  const b = new TransactionBuilder(new Account(from.publicKey(), '7'), {
    fee: '100000',
    networkPassphrase: net.passphrase,
  }).addOperation(Operation.invokeHostFunction({ func: hostFunction(tree), auth }))
  for (const o of p.more ?? []) b.addOperation(o)
  const itself = [thingOf(guard), thingOf(coin), codeKey(GUARD_CODES[0] as string)]
  const says = new SorobanDataBuilder()
    .setReadOnly(itself)
    .setReadWrite([
      thingOf(guard, nativeToScVal('safe')),
      thingOf(coin, nativeToScVal('allowance'), false),
      ...(p.touches ?? []),
    ])
  const t = b
    .setSorobanData(says.build())
    .setTimeout(p.seconds ?? THEIRS.seconds)
    .build()
  t.sign(...(p.signers ?? [from]))
  return t.toXdr()
}
const asked = (allow: string, { its = undefined as string | undefined, g = guard } = {}) =>
  readAllow({ guard: g, allow }, net, NOW, {
    of: async (x) => (x === guard ? { owner: its } : undefined),
    holds: async (x, key) => x === guard && key === nameOf(mine),
    open: async () => !off,
    coin: async (c) => c === coin,
  })
const renews = guardCalls(guard).renew(owner, [{ coin }], leaseEnd(NOW))

test('a permission from someone’s own wallet is known', async () => {
  const a = await asked(given())
  assert.deepEqual([a.kind, a.owner, a.gives], ['protect', owner, 1])
  const again = await asked(given({ tree: renews, own: [renews], byKey: [] }), { its: owner })
  assert.deepEqual([again.kind, again.owner], ['renew', owner])
})

const turnedAway: [string, () => string, Parameters<typeof asked>[1]?][] = [
  ['one for a guard we didn’t make', () => given(), { g: stranger }],
  ['one nobody signed', () => given({ signers: [] })],
  ['one somebody else signed', () => given({ signers: [toKey] })],
  ['one with a second signature on it', () => given({ signers: [ownerKey, toKey] })],
  ['one sent by another address', () => given({ from: toKey })],
  ['a guard that already protects somebody else', () => given(), { its: to }],
  ['a call that isn’t a permission', () => given({ tree: run(pays()), own: [run(pays())], byKey: [] })],
  ['the guard’s new code', () => given({ tree: guardCalls(guard).upgrade('0'.repeat(64)), byKey: [] })],
  [
    'something more in the same transaction',
    () => given({ more: [Operation.setOptions({ masterWeight: 0 })] }),
  ],
  ['one without the new key’s yes', () => given({ byKey: [] })],
  ['one without the address’s own', () => given({ own: [] })],
  ['a yes from a key the guard doesn’t have', () => given({ keys: thief })],
  ['a yes to another call', () => given({ byKey: [renews] })],
  ['a yes that lasts too long', () => given({ until: NOW + 5_000 })],
  ['a yes whose time is over', () => given({ until: NOW - 1 })],
  ['one that never ends', () => given({ seconds: 0 })],
  ['one that ends next week', () => given({ seconds: 604_800 })],
  [
    'a contract that isn’t a coin',
    () => {
      const p = protects({ coins: [stranger] })
      return given({ tree: p.guard, own: [p.owner], byKey: [p.guard] })
    },
  ],
  [
    'more coins than a wallet holds',
    () => {
      const p = protects({ coins: Array.from({ length: MOST_COINS + 1 }, () => coin) })
      return given({ tree: p.guard, own: [p.owner], byKey: [p.guard] })
    },
  ],
  [
    'the same coin twice, which would let it cost more',
    () => {
      const p = protects({ coins: [coin, coin] })
      return given({ tree: p.guard, own: [p.owner], byKey: [p.guard] })
    },
  ],
  ['one that touches a stranger’s things', () => given({ touches: [thingOf(stranger)] })],
  ['one that wakes other people’s money', () => given({ touches: [thingOf(coin, nativeToScVal('theirs'))] })],
  ['no transaction at all', () => 'AAAA'],
]
for (const [what, make, where] of turnedAway)
  test(`from someone’s own wallet, our server refuses ${what}`, async () => {
    await assert.rejects(async () => asked(make(), where), NotAllowed)
  })
test('and what it refuses in what it touches is that, and nothing else', async () => {
  for (const x of [thingOf(stranger), thingOf(coin, nativeToScVal('theirs'))])
    await assert.rejects(async () => asked(given({ touches: [x] })), /touches something else/)
})
test('and one from an address whose key is already off', async () => {
  off = true
  await assert
    .rejects(async () => asked(given()), /switched off/)
    .finally(() => {
      off = false
    })
})

const usdc = new Asset(...(USDC.testnet.split(':') as [string, string]))
const endsIt = (amount: bigint, by = owner): Tree => ({
  contract: stranger,
  function: 'approve',
  args: [
    new Address(by).toScVal(),
    new Address(to).toScVal(),
    nativeToScVal(amount, { type: 'i128' }),
    nativeToScVal(9, { type: 'u32' }),
  ],
  inside: [],
})
const cancels = (amount = '0') =>
  Operation.manageSellOffer({ selling: Asset.native(), buying: usdc, amount, price: '1', offerId: '7' })
const askedFor = (tree: Tree, auth = [asOwner(tree)]) =>
  Operation.invokeHostFunction({ func: hostFunction(tree), auth })
const tidied = (operations: xdr.Operation[], { by = ownerKey, seconds = 60, fee = '1000' } = {}) => {
  const b = new TransactionBuilder(new Account(owner, '7'), {
    fee,
    networkPassphrase: net.passphrase,
  })
  for (const o of operations) b.addOperation(o)
  const t = b.setTimeout(seconds).build()
  t.sign(by)
  return t.toXdr()
}
const tidy = (what: string, { g = guard, its = undefined as string | undefined, open = true } = {}) =>
  readTidy({ guard: g, tidy: what }, net.passphrase, {
    of: async (x) => (x === guard ? { owner: its } : undefined),
    open: async () => open,
  })
const wait = Operation.claimClaimableBalance({ balanceId: '0'.repeat(72) })

test('what puts an address in order is known, and we pay for it', async () => {
  const gone = Operation.changeTrust({ asset: usdc, limit: '0' })
  for (const some of [
    [cancels(), cancels()],
    [wait, gone],
    [askedFor(endsIt(0n))],
    [Operation.createStellarAssetContract({ asset: usdc })],
  ])
    assert.equal((await tidy(tidied(some))).source, owner)
})

const untidy: [string, () => string, Parameters<typeof tidy>[1]?][] = [
  ['an offer', () => tidied([cancels('5')])],
  [
    'a payment beside it',
    () => tidied([cancels(), Operation.payment({ destination: to, asset: usdc, amount: '1' })]),
  ],
  ['a coin that’s added', () => tidied([Operation.changeTrust({ asset: usdc })])],
  ['a new key', () => tidied([Operation.setOptions({ masterWeight: 0 })])],
  ['a permission that’s given', () => tidied([askedFor(endsIt(5n))])],
  ['one that somebody else gave', () => tidied([askedFor(endsIt(0n, to))])],
  ['two calls at once', () => tidied([askedFor(endsIt(0n)), cancels()])],
  ['any other call', () => tidied([askedFor({ ...endsIt(0n), function: 'mint' })])],
  ['one step for another address', () => tidied([Operation.bumpSequence({ bumpTo: '9', source: to })])],
  ['one nobody of theirs signed', () => tidied([cancels()], { by: toKey })],
  ['one that never ends', () => tidied([cancels()], { seconds: 0 })],
  ['one that costs too much', () => tidied([askedFor(endsIt(0n))], { fee: '9000000' })],
  ['a guard that isn’t ours', () => tidied([cancels()]), { g: stranger }],
  ['a guard of somebody else', () => tidied([cancels()]), { its: to }],
  ['a key that’s off already', () => tidied([cancels()]), { open: false }],
  ['no transaction at all', () => 'AAAA'],
]
for (const [what, make, where] of untidy)
  test(`when an address is put in order, we don’t pay for ${what}`, async () => {
    await assert.rejects(async () => tidy(make(), where), NotAllowed)
  })
