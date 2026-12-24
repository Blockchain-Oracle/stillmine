/** Our server pays the fees, so it may only carry what a wallet really asks for. One case per thing it refuses. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Keypair } from '@stellar/stellar-sdk'
import {
  approval,
  coinContract,
  entry,
  guardAddress,
  guardCalls,
  hostFunction,
  newNumber,
  payment,
  type Tree,
} from '@stillmine/core/chain'
import { NETWORKS } from '@stillmine/core/config'
import type { Job } from '@stillmine/core/flow'
import { known, NotAllowed } from './allowed.ts'

const net = NETWORKS.testnet
const NOW = 1_000
const at = (first: string) => guardAddress(net.factory, first.repeat(64), 0, net.passphrase)
const guard = at('a')
const stranger = at('b')
const owner = Keypair.random().publicKey()
const to = Keypair.random().publicKey()
const coin = coinContract('native', net.passphrase)

const job = (tree: Tree, by = guard, until = NOW + 24): Job => ({
  id: '0'.repeat(32),
  network: 'testnet',
  call: hostFunction(tree).toXdr('base64'),
  approvals: [entry(approval(by, tree, until)).toXdr('base64')],
  proof: { by: 'mark', guard, made: NOW, random: '', until },
})
const pays = (p = {}) => payment({ coin, guard, owner, to, amount: 1n, ...p })
const run = (...calls: Tree[]) => guardCalls(guard).run(newNumber(NOW), [], calls)
const read = (j: Job) => known(j, net, NOW, async (g) => (g === guard ? owner : undefined))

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
for (const [what, make] of refused) test(`refuses ${what}`, () => assert.rejects(read(make()), NotAllowed))
