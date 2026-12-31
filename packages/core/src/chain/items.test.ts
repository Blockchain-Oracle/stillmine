import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Keypair, scValToNative, xdr } from '@stellar/stellar-sdk'
import { gift, handedIn, idsFor, numberIn } from './items.ts'
import { address, i128, symbol } from './value.ts'

const owner = Keypair.random().publicKey()
const to = Keypair.random().publicKey()
const guard = 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC'

test('large collectible numbers never round to a different thing', () => {
  for (const n of [9007199254740993n, 18446744073709551616n, 340282366920938463463374607431768211455n]) {
    const ids = idsFor(String(n))
    assert.ok(ids.length)
    for (const id of ids) assert.equal(numberIn(id), String(n))
  }
  assert.deepEqual(idsFor('340282366920938463463374607431768211456'), [])
})

test('a collectible transfer uses its actual holder and the exact chosen receiver', () => {
  const id = xdr.ScVal.scvU64(9007199254740993n).toXdr('base64')
  for (const held of [undefined, 'guard'] as const) {
    const tree = gift({ guard, owner, to, item: { collection: guard, id, number: '9007199254740993', held } })
    assert.equal(tree.function, held === 'guard' ? 'transfer' : 'transfer_from')
    assert.deepEqual(
      tree.args.map(scValToNative),
      held === 'guard' ? [guard, to, 9007199254740993n] : [guard, owner, to, 9007199254740993n],
    )
  }
})

test('a coin transfer event cannot invent a collectible balance', () => {
  const event = {
    contractId: { toString: () => guard },
    topic: [symbol('transfer'), address(owner), address(to)],
    value: i128(12_3456789n),
    txHash: 'paid',
    ledger: 1000,
    ledgerClosedAt: '2026-01-01T00:00:00Z',
  }
  assert.equal(handedIn(event), undefined)
  const item = handedIn({ ...event, value: xdr.ScVal.scvU64(9007199254740993n) })
  assert.equal(item?.from, owner)
  assert.equal(item?.to, to)
  assert.equal(item && numberIn(item.id), '9007199254740993')
})
