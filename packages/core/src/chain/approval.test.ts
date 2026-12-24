import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Keypair } from '@stellar/stellar-sdk'
import { approval, entry, onlyThese, Unexpected } from './approval.ts'
import { type Grant, guardAddress, guardCalls, payment, type Tree } from './guard.ts'
import { address, i128 } from './value.ts'

const owner = Keypair.random().publicKey()
const thief = Keypair.random().publicKey()
const guard = guardAddress(
  'CAS4Q4UM24E57YMINYBWNTSNUPNGDCVNAYPIALQAD5JXTYNIIYGWPOF5',
  '00'.repeat(32),
  0,
  'Test SDF Network ; September 2015',
)
const coin = 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC'
const asked = (by: string, tree: Tree) => entry(approval(by, tree, 0))

test('an extra transfer hidden inside a permission is never signed', () => {
  const grants: Grant[] = [{ coin }]
  const wanted = guardCalls(guard).renew(owner, grants, 100)
  onlyThese([asked(owner, wanted)], [{ by: owner, tree: wanted }])

  const theft: Tree = {
    contract: coin,
    function: 'transfer',
    args: [address(owner), address(thief), i128(5n)],
    inside: [],
  }
  const inside = wanted.inside.map((t) => ({ ...t, inside: [theft] }))
  for (const answer of [
    [asked(owner, { ...wanted, inside })],
    [asked(owner, { ...wanted, inside: [...wanted.inside, theft] })],
    [asked(owner, wanted), asked(owner, theft)],
    [asked(guard, wanted)],
    [],
  ])
    assert.throws(() => onlyThese(answer, [{ by: owner, tree: wanted }]), Unexpected)
})

test('a payment to someone else, or of another amount, is never signed', () => {
  const pay = (to: string, amount: bigint) =>
    guardCalls(guard).run(
      { made: 1, random: new Uint8Array(16) },
      [],
      [payment({ coin, guard, owner, to, amount })],
    )
  const wanted = pay(owner, 1n)
  onlyThese([asked(guard, wanted)], [{ by: guard, tree: wanted }])
  for (const other of [pay(thief, 1n), pay(owner, 2n)])
    assert.throws(() => onlyThese([asked(guard, other)], [{ by: guard, tree: wanted }]), Unexpected)
})
