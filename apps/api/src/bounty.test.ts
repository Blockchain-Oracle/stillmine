import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Keypair } from '@stellar/stellar-sdk'
import { bountyFrom, shown } from './bounty.ts'

const its = Keypair.random()
const [address, key] = [its.publicKey(), its.secret()]
const opens = '2027-02-01T12:00:00.000Z'
const at = Date.parse(opens)

test('nobody gets the bounty’s key or address a moment before it opens', () => {
  const b = bountyFrom(JSON.stringify({ opens, address, key }))
  // The day, and nothing else.
  assert.deepEqual(shown(b, at - 1), { is: 'soon', opens: at })
  assert.deepEqual(shown(b, at), { opens: at, address, key })
})
test('a bounty whose key isn’t the address’s own never opens', () => {
  const wrong = { opens, address: Keypair.random().publicKey(), key }
  for (const set of [undefined, '', '{', JSON.stringify(wrong), JSON.stringify({ address, key })])
    assert.deepEqual(shown(bountyFrom(set), at + 1), { is: 'soon' })
})
