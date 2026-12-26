import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Address, nativeToScVal } from '@stellar/stellar-sdk'
import { asTheirs, type Operation, rowsFrom } from './rows.ts'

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
