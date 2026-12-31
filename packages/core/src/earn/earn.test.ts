/** An approval says exactly one thing. What we'd have a guard do is read back whole, and anything beside it isn't ours. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { xdr } from '@stellar/stellar-sdk'
import { coinContract, newNumber, type Tree } from '../chain/index.ts'
import { address, i128, list, read, symbol } from '../chain/value.ts'
import { LEND, NETWORKS, USDC, VAULTS } from '../config/index.ts'
import { type Earn, paidIn } from '../flow/action.ts'
import { costsNow } from '../swap/exactly.ts'
import { earnIn, earnTree } from './index.ts'
import { worthOf } from './vaults.ts'

const GUARD = 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC'
const { testnet, mainnet } = NETWORKS
const dollars = { id: LEND.testnet.borrows, code: 'USDC' }
const lumens = { id: 'native', code: 'XLM' }
const at = (id: string, network = testnet) => coinContract(id, network.passphrase)
const wayTo = (to: string) =>
  list([list([list([address(at('native'))]), symbol('pool'), address(to)])]).toXdr('base64')
const number = newNumber(100)
const paid = {
  ...{ coin: lumens, amount: '2000', costs: '1900', moves: 50 },
  route: wayTo(at(dollars.id)),
}

const back = (what: Earn, least?: bigint, network = testnet) => {
  const tree = earnTree(network, { guard: GUARD, what, ...(least && { least }) }, number)
  return { tree, is: earnIn(network, tree) }
}

test('everything asked of the pool is read back as what it was', () => {
  const one = { kind: 'earn', coin: dollars, amount: '1000' } as const
  const all: Earn[] = [
    { ...one, does: 'lend' },
    { ...one, does: 'take-out' },
    { ...one, does: 'take-out', all: true },
    { ...one, does: 'pay-back' },
    { ...one, does: 'pay-back', frees: true },
    { ...one, coin: lumens, does: 'put-down' },
    { ...one, coin: lumens, does: 'put-down', frees: true },
    { ...one, coin: lumens, does: 'take-back', all: true },
    { ...one, does: 'borrow', down: { coin: lumens, amount: '9000' } },
    { ...one, does: 'pay-back', all: true, home: { coin: lumens, amount: '8000' } },
    { ...one, does: 'pay-back', all: true, home: { coin: lumens, amount: '8000' }, frees: true },
  ]
  for (const what of all) assert.deepEqual(back(what).is?.what, what, what.does)
})

test('paid with another coin, only that coin leaves, and exactly so much is lent', () => {
  for (const more of [{ does: 'lend' }, { does: 'pay-back' }, { does: 'pay-back', frees: true }] as const) {
    const what: Earn = { kind: 'earn', coin: dollars, amount: '1000', ...more, pays: paid }
    const { tree, is } = back(what)
    const coins = read<{ coin: string; take: bigint }[]>(tree.args[1] as never)
    assert.deepEqual(
      coins.map((c) => [c.coin, c.take]),
      [
        [at('native'), 2000n],
        [at(dollars.id), 0n],
      ],
    )
    const said = is?.what
    assert.deepEqual([said?.does, said?.amount, said?.frees], [what.does, '1000', what.frees])
    assert.deepEqual([said?.pays?.coin.id, said?.pays?.amount], [at('native'), '2000'])
    assert.equal(said?.pays?.route, paid.route)
    assert.deepEqual(is?.through, [at(dollars.id)])
  }
  // The exchange's way has to end at the pool's own coin.
  const astray = { ...paid, route: wayTo(at(USDC.testnet)) }
  assert.equal(back({ kind: 'earn', coin: dollars, amount: '1', does: 'lend', pays: astray }).is, undefined)
})

test('what they’re short of comes from another coin, and what they have goes as it is', () => {
  const home = { coin: lumens, amount: '8000' }
  const one = { kind: 'earn', coin: dollars, amount: '1000', does: 'pay-back', all: true, home } as const
  const what: Earn = { ...one, pays: { ...paid, own: '990' } }
  const { tree, is } = back(what)
  assert.deepEqual(
    read<{ coin: string; take: bigint; least: bigint }[]>(tree.args[1] as never).map((c) => [
      ...[c.coin, c.take, c.least],
    ]),
    [
      [at('native'), 2000n, 8000n],
      [at(dollars.id), 990n, 0n],
    ],
  )
  // The exchange makes no more than what's missing.
  const [swap] = read<{ args: unknown[] }[]>(tree.args[2] as never)
  assert.equal(swap?.args[3], 10n)
  assert.deepEqual([is?.what.pays?.own, is?.what.amount, is?.what.all], ['990', '1000', true])
  // Nothing to change is no way to pay.
  assert.equal(back({ ...one, pays: { ...paid, own: '1001' } }).is, undefined)
})

test('with all of a loan paid, what stood behind it comes home, and never less than was said', () => {
  const home = { coin: lumens, amount: '8000' }
  const one = { kind: 'earn', coin: dollars, amount: '1000', does: 'pay-back', all: true, home } as const
  const taken = (what: Earn) =>
    read<{ coin: string; take: bigint; least: bigint }[]>(back(what).tree.args[1] as never).map((c) => [
      ...[c.coin, c.take, c.least],
    ])
  assert.deepEqual(taken(one), [
    [at('native'), 0n, 8000n],
    [at(dollars.id), 1000n, 0n],
  ])
  // Paid with Lumens too, it's one coin that goes and comes.
  const both: Earn = { ...one, pays: paid }
  assert.deepEqual(taken(both), [
    [at('native'), 2000n, 8000n],
    [at(dollars.id), 0n, 0n],
  ])
  const { is } = back(both)
  assert.deepEqual([is?.what.home, is?.what.all, is?.what.pays?.amount], [home, true, '2000'])
  // Paid with a third one: what they pay with stays first, and the pool's own last.
  const third: Earn = {
    ...one,
    pays: { ...paid, coin: { id: USDC.testnet, code: 'USDC' }, route: wayTo(at(dollars.id)) },
  }
  assert.deepEqual(
    taken(third).map(([coin]) => coin),
    [at(USDC.testnet), at('native'), at(dollars.id)],
  )
  // 2,000 at most went, 100 of them weren't needed, and the 8,000 came with those.
  assert.equal(paidIn(both, { spare: '8100' }).units, 1900n)
  // The same when it's only tried: without the 8,000 it would have cost less than nothing.
  const tried = list([i128(8100n), i128(0n)])
  assert.equal(costsNow(tried, 2000n, 50, 8000n).costs, '1900')
})

test('one thing more, less or elsewhere, and it isn’t ours', () => {
  const { tree } = back({ kind: 'earn', coin: dollars, amount: '1000', does: 'lend', pays: paid })
  const [n, coins, calls] = tree.args
  const said = (xs: unknown) => ((xs as { value: unknown[] }).value ?? []) as never[]
  const now = (c: unknown[], k: unknown[]): Tree => ({
    ...tree,
    args: [n, list(c as never), list(k as never)] as never,
  })
  assert.ok(earnIn(testnet, now(said(coins), said(calls))))
  for (const [c, k] of [
    [said(coins), said(calls).slice(1)],
    [said(coins), [...said(calls), ...said(calls)]],
    [said(coins), said(calls).slice(0, 1)],
    [said(coins).slice(0, 1), said(calls)],
    [said(coins).toReversed(), said(calls)],
  ] as const)
    assert.equal(earnIn(testnet, now([...c], [...k])), undefined)
  // A swap that nothing is lent from is a swap, and not this.
  assert.equal(earnIn(testnet, { ...tree, function: 'renew' }), undefined)
  assert.equal(earnIn(mainnet, tree), undefined)
})

test('a vault’s shares stay with the guard, and only its owner’s guard turns them back', () => {
  const its = VAULTS.mainnet?.gami
  assert.ok(its)
  const one = { kind: 'earn', vault: 'gami', coin: { id: its.coin, code: 'USDC' }, amount: '1000' } as const
  const lend = back({ ...one, does: 'lend' }, undefined, mainnet)
  assert.deepEqual(lend.is?.what, { ...one, does: 'lend' })
  const [call] = read<{ contract: string; args: unknown[] }[]>(lend.tree.args[2] as never)
  assert.deepEqual([call?.contract, call?.args], [its.at, [1000n, GUARD, GUARD, GUARD]])
  const out: Earn[] = [
    { ...one, does: 'take-out' },
    { ...one, does: 'take-out', all: true, shares: '9750586124350' },
  ]
  for (const what of out) assert.deepEqual(back(what, undefined, mainnet).is?.what, what)
  // Shares for somebody else.
  const [mine, other] = [GUARD, its.at].map((x) => address(x).toXdr('hex')) as [string, string]
  const parts = lend.tree.args[2]?.toXdr('hex').split(mine) ?? []
  assert.equal(parts.length, 4)
  for (const n of [1, 2, 3]) {
    const calls = parts.reduce((all, part, i) => all + (i === n ? other : mine) + part)
    const args = [...lend.tree.args.slice(0, 2), xdr.ScVal.fromXdr(calls, 'hex')]
    assert.equal(earnIn(mainnet, { ...lend.tree, args }), undefined)
  }
  // Testnet has another, so nothing there is one.
  assert.equal(earnIn(testnet, lend.tree), undefined)
  assert.throws(() => back({ ...one, does: 'lend' }))
  assert.throws(() => back({ ...one, does: 'borrow' }, undefined, mainnet))
})

test('the traders’ pot takes back exactly the shares it was allowed, and says the least that comes out', () => {
  const its = VAULTS.testnet?.pot
  assert.ok(its?.shares)
  const one = { kind: 'earn', vault: 'pot', coin: { id: its.coin, code: 'USDC' }, amount: '1000' } as const
  const all: Earn[] = [
    { ...one, does: 'lend', shares: '670' },
    { ...one, does: 'take-out', shares: '680' },
  ]
  for (const what of all) assert.deepEqual(back(what).is?.what, what)
  assert.equal(at(its.coin), its.is)
  const pays = { ...paid, route: wayTo(its.is) }
  const lend = back({ ...one, does: 'lend', shares: '670', pays }).is?.what
  assert.deepEqual([lend?.amount, lend?.shares, lend?.pays?.amount], ['1000', '670', '2000'])
  // Allowed one share more than it takes.
  const { tree } = back({ ...one, does: 'take-out', shares: '680' })
  const calls = read<{ contract: string; function: string }[]>(tree.args[2] as never)
  assert.deepEqual(
    calls.map((c) => [c.contract, c.function]),
    [
      [its.shares, 'approve'],
      [its.at, 'withdraw'],
    ],
  )
  const [before = '', after = ''] = (tree.args[2]?.toXdr('hex') ?? '').split('00000000000002a8', 2)
  const rest = (tree.args[2]?.toXdr('hex') ?? '').slice(before.length + 16)
  assert.ok(after.length)
  const args = [...tree.args.slice(0, 2), xdr.ScVal.fromXdr(`${before}00000000000002a9${rest}`, 'hex')]
  assert.equal(earnIn(testnet, { ...tree, args }), undefined)
})

test('what shares are worth is the vault’s own sum', () => {
  // Read from Stellar on 2026-12-30: one dollar brought 9,750,586,124,350 shares, and they're worth a hair less than it.
  const vault = {
    all: 19_041_270_229_952n + 361_713_531_300_000n,
    supply: 371_258_248_457_790_911_879n,
    offset: 6,
  }
  const worth = worthOf(9_750_586_124_350n, vault)
  assert.ok(worth >= 9_999_990n && worth <= 10_000_010n, `${worth}`)
  assert.equal(worthOf(0n, vault), 0n)
})
