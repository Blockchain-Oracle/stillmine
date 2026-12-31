import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Address, nativeToScVal, type xdr } from '@stellar/stellar-sdk'
import { outTree } from '../across/index.ts'
import { guardCalls, newNumber, type Tree } from '../chain/index.ts'
import { address, i128, list, struct, symbol, u32 } from '../chain/value.ts'
import { BRIDGE, DEPOSIT_MEMO, NETWORKS, NOETHER, OURS, ROUNDS, USDC, ZENEX } from '../config/index.ts'
import type { Out, Trade } from '../flow/action.ts'
import { betTree, type Round, roundCalls } from '../rounds/index.ts'
import { zenexCalls } from '../trade/zenex.ts'
import { asTheirs, type Operation, rowsFrom, toAsk } from './rows.ts'

const ME = 'GAROTBRBI6KR7W76G6UVGOJVVKEDKTLY3BIX4NMIWOHNKBKSCA6NR77T'
const op = (hash: string, type: string, more: Partial<Operation> = {}): Operation => ({
  id: hash,
  paging_token: hash,
  type,
  created_at: '2026-12-24T12:00:00Z',
  transaction_hash: hash,
  ...more,
})
const called = (name: string, amount: bigint) => ({
  parameters: [
    new Address(ME).toScVal(),
    nativeToScVal(name, { type: 'symbol' }),
    new Address(ME).toScVal(),
    new Address(ME).toScVal(),
    nativeToScVal(amount, { type: 'i128' }),
    nativeToScVal(9, { type: 'u32' }),
  ].map((v) => ({ value: v.toXdr('base64') })),
})
const kinds = (...o: Operation[]) => rowsFrom(o, ME).map((r) => r.kind)

test('A permission given and a permission ended are told apart, from Stellar’s own bytes', () => {
  assert.deepEqual(kinds(op('a', 'invoke_host_function', called('approve', 0n))), ['ended'])
  assert.deepEqual(kinds(op('a', 'invoke_host_function', called('approve', 5n))), ['allowed'])
  assert.deepEqual(kinds(op('a', 'invoke_host_function', called('deposit', 0n))), ['app'])
})

test('An offer isn’t money moving, and swapping your own coins isn’t a payment', () => {
  assert.deepEqual(kinds(op('a', 'manage_sell_offer', { amount: '100.0000000' })), ['offer'])
  assert.deepEqual(kinds(op('a', 'manage_buy_offer', { amount: '0.0000000' })), ['offer-ended'])
  const swap = { from: ME, to: ME, amount: '50.0000000', asset_type: 'credit_alphanum4', asset_code: 'USDC' }
  assert.deepEqual(kinds(op('a', 'path_payment_strict_receive', swap)), ['swapped'])
})

test('Stellar’s deposit, put down by us, is never money that came', () => {
  const opened = (funder: string) =>
    rowsFrom([op('a', 'create_account', { account: ME, funder, starting_balance: '10.0000000' })], ME)[0]
  assert.deepEqual([opened(OURS[0] as string)?.amount, opened(OURS[0] as string)?.deposit], ['4.5', '5.5'])
  assert.deepEqual([opened('GFRIEND')?.amount, opened('GFRIEND')?.deposit], ['10.0000000', undefined])
  const paid = (from: string, memo: string) => {
    const transaction = { memo, memo_type: 'text', fee_account: from, fee_charged: '100' }
    const o = op('b', 'payment', { from, to: ME, amount: '0.5000000', asset_type: 'native', transaction })
    return rowsFrom([o], ME)[0]
  }
  const ours = paid(OURS[1] as string, DEPOSIT_MEMO)
  assert.deepEqual(
    [ours?.kind, ours?.deposit, ours?.amount, ours?.memo],
    ['deposit', '0.5000000', undefined, undefined],
  )
  // Free Testnet XLM comes from the same account, and is theirs. A stranger's note changes nothing.
  assert.equal(paid(OURS[0] as string, '')?.kind, 'received')
  assert.equal(paid('GSTRANGER', DEPOSIT_MEMO)?.kind, 'received')
})

test('The lock names the whole transaction it’s part of', () => {
  const lock = op('a', 'set_options', { master_key_weight: 0 })
  assert.deepEqual(kinds(op('a', 'set_options'), lock, op('a', 'set_options')), ['protected'])
})

test('Closing it after a change isn’t the first time it’s made quantum-safe', () => {
  const lock = op('a', 'set_options', { master_key_weight: 0 })
  const clear = op('a', 'set_options', { signer_key: 'TBGF', signer_weight: 0 })
  const add = op('a', 'set_options', { signer_key: 'TBGF', signer_weight: 1 })
  const old = op('a', 'set_options', { signer_key: 'GBGF', signer_weight: 0 })
  assert.equal(rowsFrom([add, old, lock], ME)[0]?.again, undefined)
  assert.equal(rowsFrom([clear, lock, add], ME)[0]?.again, true)
})

test('a payment of nothing, written by a stranger, is no row at all', () => {
  const asset = { asset_type: 'credit_alphanum4', asset_code: 'USDC', asset_issuer: 'GI' }
  const op = (amount: string, source: string) =>
    ({
      ...{ id: '1', paging_token: '1', type: 'invoke_host_function', transaction_hash: 'h' },
      ...{ created_at: '2026-12-24T10:00:00Z', source_account: source },
      asset_balance_changes: [{ ...asset, from: 'ME', to: 'THIEF', amount }],
    }) as Operation
  assert.deepEqual(rowsFrom([op('0.0000000', 'THIEF')], 'ME'), [])
  assert.equal(rowsFrom([op('1.0000000', 'CARRIER')], 'ME')[0]?.kind, 'sent')
})

test('a memo keeps its kind, so paying again sends the same one', () => {
  const memo = (memo_type: string, value: string) => {
    const transaction = { memo: value, memo_type, fee_charged: '100', fee_account: ME }
    const [r] = rowsFrom(
      [op('a', 'payment', { from: ME, to: 'B', amount: '5.0', asset_type: 'native', transaction })],
      ME,
    )
    return r?.memo
  }
  assert.deepEqual(memo('id', '1048576'), { kind: 'id', value: '1048576' })
  assert.deepEqual(memo('text', '1048576'), { kind: 'text', value: '1048576' })
  assert.deepEqual(memo('hash', `${'q6ur'.repeat(10)}q6s=`), { kind: 'hash', value: 'ab'.repeat(32) })
  assert.equal(memo('none', ''), undefined)
})

test('a swap is one row that says what went and what came, whatever came back in between', () => {
  const usd = { asset_type: 'credit_alphanum4', asset_code: 'USDC', asset_issuer: 'GI' }
  const xlm = { asset_type: 'native' }
  const call = (...asset_balance_changes: NonNullable<Operation['asset_balance_changes']>) =>
    rowsFrom([op('a', 'invoke_host_function', { source_account: 'CARRIER', asset_balance_changes })], ME)
  const [row, ...more] = call(
    { ...xlm, from: ME, to: 'GUARD', amount: '100.0000000' },
    { ...xlm, from: 'GUARD', to: 'POOL', amount: '90.0000000' },
    { ...usd, from: 'POOL', to: 'GUARD', amount: '40.0000000' },
    { ...xlm, from: 'GUARD', to: ME, amount: '10.0000000' },
    { ...usd, from: 'GUARD', to: ME, amount: '40.0000000' },
  )
  assert.equal(more.length, 0)
  assert.deepEqual([row?.kind, row?.coin?.id, row?.amount], ['swapped', 'USDC:GI', '40'])
  assert.deepEqual(row?.gave, { coin: { id: 'native', code: 'XLM' }, amount: '90' })
  const { who, ...own } = row as NonNullable<typeof row>
  assert.deepEqual([who, asTheirs([{ ...own, who }], 'GUARD')], ['GUARD', [own]])
  // Two that went, or only one that moved, is still what it was.
  const two = call({ ...xlm, from: ME, to: 'P', amount: '1.0' }, { ...usd, from: ME, to: 'P', amount: '1.0' })
  assert.deepEqual(
    two.map((r) => r.kind),
    ['sent', 'sent'],
  )
  assert.equal(call({ ...xlm, from: ME, to: 'B', amount: '5.0' })[0]?.kind, 'sent')
})

test('a swap on Stellar’s own market says what it took too', () => {
  const [row] = rowsFrom(
    [
      op('a', 'path_payment_strict_send', {
        ...{ from: ME, to: ME, amount: '50.0000000', asset_type: 'native' },
        ...{ source_asset_type: 'credit_alphanum4', source_asset_code: 'USDC', source_asset_issuer: 'GI' },
        source_amount: '6.0000000',
      }),
    ],
    ME,
  )
  assert.deepEqual(
    [row?.kind, row?.coin?.code, row?.gave],
    ['swapped', 'XLM', { coin: { id: 'USDC:GI', code: 'USDC' }, amount: '6.0000000' }],
  )
})

test('somebody who takes a coin and sends a speck of another back didn’t swap, they took it', () => {
  const usd = { asset_type: 'credit_alphanum4', asset_code: 'USDC', asset_issuer: 'GI' }
  const asset_balance_changes = [
    { ...usd, from: ME, to: 'THIEF', amount: '1000.0000000' },
    { asset_type: 'native', from: 'THIEF', to: ME, amount: '0.0000001' },
  ]
  const taken = [op('a', 'invoke_host_function', { source_account: 'THIEF', asset_balance_changes })]
  const [went, came, ...more] = asTheirs(rowsFrom(taken, ME), 'GUARD')
  assert.equal(more.length, 0)
  assert.deepEqual([went?.kind, went?.coin?.code, went?.amount, went?.who], ['sent', 'USDC', '1000', 'THIEF'])
  assert.deepEqual(
    [came?.kind, came?.amount, came?.who, came?.gave],
    ['received', '0.0000001', 'THIEF', undefined],
  )
  assert.notEqual(went?.id, came?.id)
  // Their own account asked for it, on some other exchange: that's a swap.
  const theirs = [op('a', 'invoke_host_function', { source_account: ME, asset_balance_changes })]
  assert.deepEqual(
    asTheirs(rowsFrom(theirs, ME), 'GUARD').map((r) => [r.kind, r.who]),
    [['swapped', undefined]],
  )
})

test('a coin its maker takes back isn’t a swap, whatever they send along', () => {
  const asset_balance_changes = [
    {
      asset_type: 'credit_alphanum4',
      asset_code: 'EUR',
      asset_issuer: 'GI',
      from: ME,
      amount: '1000.0000000',
    },
    { asset_type: 'native', from: 'MAKER', to: ME, amount: '0.0000001' },
  ]
  const rows = rowsFrom([op('a', 'invoke_host_function', { source_account: 'X', asset_balance_changes })], ME)
  assert.deepEqual(
    asTheirs(rows, 'GUARD').map((r) => [r.kind, r.coin?.code, r.amount]),
    [
      ['sent', 'EUR', '1000.0000000'],
      ['received', 'XLM', '0.0000001'],
    ],
  )
})

const usdc = { asset_type: 'credit_alphanum4', asset_code: 'USDC', asset_issuer: USDC.testnet.split(':')[1] }
const said = (...v: { toXdr(f: 'base64'): string }[]) => v.map((x) => ({ value: x.toXdr('base64') }))

test('dollars to another network say which, to whom, and what getting there cost', () => {
  const guard = BRIDGE.mainnet.gives
  const to = '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed'
  const tree = outTree(
    NETWORKS.testnet,
    {
      guard,
      what: {
        ...{ kind: 'out', coin: { id: USDC.testnet, code: 'USDC' }, amount: '500000000', fee: '524800' },
        ...{ there: 'base', to },
      },
    },
    { made: 1, random: new Uint8Array(16) },
  )
  const left = op('a', 'invoke_host_function', {
    source_account: 'OURS',
    parameters: said(new Address(guard).toScVal(), nativeToScVal('run', { type: 'symbol' }), ...tree.args),
    asset_balance_changes: [
      { ...usdc, from: ME, to: guard, amount: '50.0000000' },
      { ...usdc, from: guard, to: BRIDGE.testnet.takes, amount: '50.0000000' },
    ],
  })
  const [mine, ...more] = asTheirs(rowsFrom([left], ME), guard)
  assert.equal(more.length, 0)
  assert.deepEqual([mine?.kind, mine?.amount, mine?.coin?.code, mine?.who], ['sent', '50', 'USDC', undefined])
  assert.deepEqual(mine?.across, { id: 'base', who: to.toLowerCase(), fee: '0.05248' })
  // Through somebody else's guard it's money that went to a stranger.
  const [theirs] = asTheirs(rowsFrom([left], ME), 'GUARD')
  assert.deepEqual([theirs?.who, theirs?.across], [guard, undefined])
})

test('dollars to Solana say whose they are, and not only which account they went to', () => {
  const guard = BRIDGE.mainnet.gives
  const to = 'BRRQ4qUdTgWtoGQBV6bpQgFeYWBe4iP1FdRSd4ahPEqo'
  for (const opens of [undefined, true] as const) {
    const what: Out = {
      ...{ kind: 'out', coin: { id: USDC.testnet, code: 'USDC' }, amount: '500000000', fee: '524800' },
      ...{ there: 'solana', to, ...(opens && { opens }) },
    }
    const tree = outTree(NETWORKS.testnet, { guard, what }, { made: 1, random: new Uint8Array(16) })
    const left = op('a', 'invoke_host_function', {
      source_account: 'OURS',
      parameters: said(
        ...[new Address(guard).toScVal(), nativeToScVal('run', { type: 'symbol' }), ...tree.args],
      ),
      asset_balance_changes: [
        { ...usdc, from: ME, to: guard, amount: '50.0000000' },
        { ...usdc, from: guard, to: BRIDGE.testnet.takes, amount: '50.0000000' },
      ],
    })
    const [mine] = asTheirs(rowsFrom([left], ME), guard)
    assert.deepEqual(mine?.across, { id: 'solana', who: to, fee: '0.05248' })
  }
})

test('dollars from another network say who sent them there, in Circle’s own words', () => {
  const owner = 'GCSSSSENYB5B25I3SFRXRNFCSF3QR4WIT6WOX5HFWY5LKDXFM5SG2LQS'
  const gives = BRIDGE.testnet.gives
  // 609e8f19defaf16a31d7c9a1163e55398c0162b1bfe69186de950ea2ae170065
  const words =
    'AAAADQAAAdAAAAABAAAAGgAAABv9OndrylCdBz0b+e3tH4Tg8l/N8MAnK+qlorgtBQSeagAAAAAAAAAAAAAAAI/muZncaAzP3Vv36wl0IYviVC2q2m+e4HhsgSNE2CgX7xm2SLSvEg+L0Qv2WOa5nqz/JLg96GrFC0fq8oQP4j5IF5VRZg/RBy+6b0RdSmvXr0q5PgAAB9AAAAfQAAAAAQAAAAAAAAAAAAAAADYAAAAAAAAAAAAAAAAAAAAAAAAAPehqxQtH6vKED+I+SBeVUWYP0Qcvum9EXUpr169KuT4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB6EgAAAAAAAAAAAAAAAAED6S80H4fs+nhErBORnc5DJesQQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADhHQ1NTU1NFTllCNUIyNUkzU0ZSWFJORkNTRjNRUjRXSVQ2V09YNUhGV1k1TEtEWEZNNVNHMkxRUw=='
  const came = (bridge: string) =>
    rowsFrom(
      [
        op('a', 'invoke_host_function', {
          source_account: 'OURS',
          parameters: [
            ...said(new Address(bridge).toScVal(), nativeToScVal('mint_and_forward', { type: 'symbol' })),
            ...[{ value: words }, { value: words }],
          ],
          asset_balance_changes: [
            { ...usdc, to: bridge, amount: '2.0000000' } as never,
            { ...usdc, from: bridge, to: owner, amount: '2.0000000' },
          ],
        }),
      ],
      owner,
    )
  const [row, ...more] = came(gives)
  assert.equal(more.length, 0)
  assert.deepEqual(
    [row?.kind, row?.amount, row?.who, row?.across],
    ['received', '2', undefined, { id: 'arc', who: '0x40fa4bcd07e1fb3e9e112b04e4677390c97ac410' }],
  )
  // Anyone can write a contract with that name. Only Circle's says where money came from.
  assert.equal(came(BRIDGE.mainnet.takes)[0]?.across, undefined)
})

test('whatever a stranger calls their contract with, the others are still there', () => {
  const real = op('real', 'payment', {
    ...{ from: 'ADA', to: ME, amount: '5.0000000', asset_type: 'native' },
  })
  const speck = [{ asset_type: 'native', from: 'MAL', to: ME, amount: '0.0000001' }]
  const theirs = new Address(ME).toScVal()
  const name = nativeToScVal('run', { type: 'symbol' })
  const run = (calls: unknown) =>
    op('odd', 'invoke_host_function', {
      source_account: 'MAL',
      // The speck went from them to us, and one of ours to them, so it looks like money that left.
      asset_balance_changes: [...speck, { asset_type: 'native', from: ME, to: 'MAL', amount: '0.0000009' }],
      parameters: [theirs, name, theirs, theirs, nativeToScVal(calls)].map((v) => ({
        value: v.toXdr('base64'),
      })),
    })
  const takes = BRIDGE.testnet.takes
  const long = 'z'.repeat(100_000)
  const odd: unknown[] = [
    [{}, { contract: takes, args: 5 }],
    [{}, { contract: takes, args: 'text' }],
    [{}, { contract: takes }],
    [{}, { contract: takes, args: [1, 2, 5, long, 0, 0, 1, 0, long] }],
    [{ contract: takes, args: 5 }],
    [1, 2],
    [null, null],
    'text',
    5,
  ]
  for (const calls of odd) {
    // Its own work, and not how busy the computer is.
    const start = process.cpuUsage()
    const rows = rowsFrom([run(calls), real], ME)
    assert.equal(rows.at(-1)?.hash, 'real', JSON.stringify(calls)?.slice(0, 60))
    assert.ok(process.cpuUsage(start).user < 200_000, 'It takes too long to read')
  }
  // Bytes that aren't even that.
  const broken = op('odd', 'invoke_host_function', {
    source_account: 'MAL',
    asset_balance_changes: speck,
    parameters: [{ value: '%%%' }, { value: '%%%' }, { value: '%%%' }, { value: '' }, { value: '%%%' }],
  })
  assert.deepEqual(
    rowsFrom([broken, real], ME).map((r) => r.kind),
    ['received', 'received'],
  )
})

test('what a stranger does with an account in it isn’t something its owner did', () => {
  assert.deepEqual(kinds(op('a', 'create_claimable_balance', { source_account: 'MAL' })), [])
  assert.deepEqual(kinds(op('a', 'set_trust_line_flags', { source_account: 'MAL' })), [])
  assert.deepEqual(kinds(op('a', 'create_claimable_balance', { source_account: ME })), ['app'])
})

test('one who pays in another coin than arrives sees what they paid', () => {
  const o = op('a', 'path_payment_strict_receive', {
    ...{ from: ME, to: 'ADA', source_account: ME, amount: '35.0000000' },
    ...{ asset_type: 'credit_alphanum4', asset_code: 'USDC', asset_issuer: 'GI' },
    ...{ source_asset_type: 'native', source_amount: '100.0000000' },
  })
  const [r] = rowsFrom([o], ME)
  assert.deepEqual([r?.kind, r?.coin?.code, r?.amount, r?.who], ['sent', 'XLM', '100.0000000', 'ADA'])
  const [there] = rowsFrom([o], 'ADA')
  assert.deepEqual([there?.kind, there?.coin?.code, there?.amount], ['received', 'USDC', '35.0000000'])
})

test('closing many addresses into somebody else’s doesn’t make their page ask about all of them', () => {
  const all = Array.from({ length: 60 }, (_, n) =>
    op(`m${n}`, 'account_merge', { account: `A${n}`, into: ME, source_account: `A${n}` }),
  )
  const { addresses, closed } = toAsk(all, ME)
  assert.deepEqual([addresses.length, closed.length], [20, 20])
  // The others are still lines, without an amount nobody looked up.
  assert.equal(rowsFrom(all, ME).length, 60)
})

test('A bet says which round and side, and what a round paid says which one', () => {
  const guard = 'CCLSTNBFP3LI2H6344UWCVLF5FYH3RFJ7LSMB7DZAQ22MK4HEOCJUELD'
  const at = ROUNDS.testnet?.at as string
  const round: Round = { coin: 'BTC', minutes: 5, start: 1_798_640_700 }
  const [code = '', issuer = ''] = USDC.testnet.split(':')
  const coin = { asset_type: 'credit_alphanum4', asset_code: code, asset_issuer: issuer, type: 'transfer' }
  const asked = (contract: string, name: string, args: xdr.ScVal[]) => ({
    parameters: [new Address(contract).toScVal(), nativeToScVal(name, { type: 'symbol' }), ...args].map(
      (v) => ({
        value: v.toXdr('base64'),
      }),
    ),
  })
  const what = {
    ...{ kind: 'bet' as const, round, side: 'down' as const, puts: '70000000', amount: '70000000' },
    coin: { id: USDC.testnet, code },
  }
  const bet = betTree(
    NETWORKS.testnet,
    { guard, owner: ME, what },
    {
      ...{ made: 1, random: new Uint8Array(32) },
    },
  )
  const put = op('a', 'invoke_host_function', {
    ...asked(guard, bet.function, bet.args),
    asset_balance_changes: [{ ...coin, from: ME, to: guard, amount: '7.0000000' }],
  })
  const [mine] = asTheirs(rowsFrom([put], ME), guard)
  assert.deepEqual(
    [mine?.kind, mine?.amount, mine?.round],
    ['bet', '7', { name: 'BTC-5-1798640700', side: 'down', puts: '7' }],
  )
  // Through a guard that isn't theirs, it's money that somebody took.
  assert.equal(asTheirs(rowsFrom([put], ME), 'COTHER')[0]?.kind, 'sent')

  const pay = roundCalls(at).pay(round, [guard])
  const paid = asked(at, pay.function, pay.args)
  const came = { ...coin, from: at, to: ME, amount: '11.8500000' }
  const [won] = rowsFrom([op('b', 'invoke_host_function', { ...paid, asset_balance_changes: [came] })], ME)
  assert.deepEqual([won?.kind, won?.amount, won?.round?.name], ['paid-out', '11.85', 'BTC-5-1798640700'])
  // Somebody else was a second too late with the same, and Stellar lists it here all the same.
  assert.deepEqual(kinds(op('c', 'invoke_host_function', paid)), [])
})

test('an order at Zenex: what it was for, and never the cent it costs', () => {
  const its = ZENEX.mainnet as NonNullable<typeof ZENEX.mainnet>
  const guard = 'CCBNPPR56ENZ6CRBISB3YEX3BNVUJVDIUF25PMUCJRVVQZ5CF632YSEJ'
  const usd = { asset_type: 'credit_alphanum4', asset_code: 'USDC', asset_issuer: 'GI' }
  const row = (what: Partial<Trade>, amount: string, back = false) => {
    const w: Trade = {
      ...{ kind: 'trade', does: 'open', by: 'zenex', on: 'XLM', long: true, times: 10 },
      ...{ coin: { id: its.coin, code: 'USDC' }, amount: '0', ...what },
    }
    const { calls } = zenexCalls('mainnet', { guard, what: w, dollars: its.market })
    const { args } = guardCalls(guard).run(newNumber(1), [], calls)
    const parameters = [address(guard), symbol('run'), ...args].map((v) => ({
      ...{ type: '', value: v.toXdr('base64') },
    }))
    const moved = { ...usd, from: back ? guard : ME, to: back ? ME : guard, amount }
    const asset_balance_changes = amount === '0' ? [] : [moved]
    const [r] = asTheirs(
      rowsFrom(
        [op('a', 'invoke_host_function', { source_account: 'CARRIER', parameters, asset_balance_changes })],
        ME,
      ),
      guard,
    )
    return [r?.kind, r?.amount, r?.trade]
  }
  const on = { on: 'XLM', long: true } as const
  assert.deepEqual(row({ puts: '10000000' }, '1.0100000'), [
    ...['trade', '1.01'],
    { does: 'open', ...on, times: 10, puts: '1' },
  ])
  assert.deepEqual(row({ does: 'add', puts: '20000000' }, '2.0100000'), [
    'trade',
    '2.01',
    { does: 'add', ...on },
  ])
  assert.deepEqual(row({ does: 'close' }, '0.0100000'), ['trade', undefined, { does: 'close', ...on }])
  assert.deepEqual(row({ does: 'set', stop: '900000' }, '0.0100000'), [
    ...['trade', undefined],
    { does: 'set', ...on },
  ])
  assert.deepEqual(row({ does: 'undo', id: '3' }, '1.0100000', true), [
    'trade-back',
    '1.01',
    { does: 'undo', on: 'XLM' },
  ])
})

test('money into a trade, and what came home from it by itself', () => {
  const its = NOETHER.testnet as NonNullable<typeof NOETHER.testnet>
  const guard = 'CCBNPPR56ENZ6CRBISB3YEX3BNVUJVDIUF25PMUCJRVVQZ5CF632YSEJ'
  const price = struct({ asset: symbol('BTC'), prices: list([i128(1n)]) })
  const said = (tree: Tree) =>
    [address(tree.contract), symbol(tree.function), ...tree.args].map((v) => ({
      ...{ type: '', value: v.toXdr('base64') },
    }))
  const usd = { asset_type: 'credit_alphanum4', asset_code: 'USDC', asset_issuer: 'GI' }
  const row = (tree: Tree, from: string, to: string) =>
    asTheirs(
      rowsFrom(
        [
          op('a', 'invoke_host_function', {
            ...{ source_account: 'CARRIER', parameters: said(tree) },
            asset_balance_changes: [{ ...usd, from, to, amount: '25.0000000' }],
          }),
        ],
        ME,
      ),
      guard,
    )
  const args = [address(guard), i128(250_000_000n), u32(5), u32(1), i128(1n), price]
  const call: Tree = { contract: its.router, function: 'open_with_price', args, inside: [] }
  const opens = guardCalls(guard).run(newNumber(1), [], [call])
  assert.deepEqual(
    row(opens, ME, guard).map((r) => [r.kind, r.amount, r.trade, r.who]),
    [['trade', '25', { does: 'open', long: false, times: 5, puts: '25', on: 'BTC' }, undefined]],
  )
  const home: Tree = { contract: guard, function: 'home', args: [address(its.market)], inside: [] }
  assert.deepEqual(
    row(home, guard, ME).map((r) => [r.kind, r.amount, r.trade]),
    [['trade-back', '25', { does: 'by-itself' }]],
  )
  // The same word from a contract that isn't theirs is only money that came.
  assert.deepEqual(
    row({ ...home, contract: its.market }, its.market, ME).map((r) => [r.kind, r.amount, r.who]),
    [['received', '25', its.market]],
  )
})
