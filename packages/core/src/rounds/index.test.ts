import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Keypair, scValToNative } from '@stellar/stellar-sdk'
import { guardAddress } from '../chain/index.ts'
import { NETWORKS, ROUNDS } from '../config/index.ts'
import type { Bet } from '../flow/action.ts'
import { betIn, betTree } from './index.ts'

const net = NETWORKS.testnet
const guard = guardAddress(net.factory, 'ab'.repeat(32), 0, net.passphrase)
const owner = Keypair.random().publicKey()
const stranger = Keypair.random().publicKey()
const number = { made: 1000, random: new Uint8Array(16).fill(1) }
const what: Bet = {
  kind: 'bet',
  coin: { id: ROUNDS.testnet?.coin as string, code: 'USDC' },
  amount: '250000000',
  puts: '250000000',
  side: 'up',
  round: { coin: 'BTC', minutes: 5, start: 1_800_000_000 },
}

test('a bet belongs to the guard but its winnings go to the owner’s address on either side', () => {
  for (const side of ['up', 'down'] as const) {
    const tree = betTree(net, { guard, owner, what: { ...what, side } }, number)
    const [, , calls] = tree.args.map(scValToNative) as [unknown, unknown, { args: unknown[] }[]]
    assert.deepEqual(
      calls[0]?.args.slice(2),
      side === 'up' ? [250_000000n, 0n, owner] : [0n, 250_000000n, owner],
    )
    assert.equal(calls[0]?.args[0], guard)
    assert.equal(betIn(net, owner, tree)?.what.side, side)
  }
})

test('a bet paying someone else cannot be carried as this owner’s bet', () => {
  const tree = betTree(net, { guard, owner: stranger, what }, number)
  assert.equal(betIn(net, owner, tree), undefined)
  assert.ok(betIn(net, stranger, tree))
})
