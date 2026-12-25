import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Address, nativeToScVal } from '@stellar/stellar-sdk'
import { type Operation, rowsFrom } from './rows.ts'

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
