import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Keypair, type rpc, scValToNative, type Transaction } from '@stellar/stellar-sdk'
import {
  approval,
  coinContract,
  entry,
  guardAddress,
  hex,
  readApproval,
  readCall,
  type Stellar,
  Unexpected,
} from '../chain/index.ts'
import { BLOCKS, NETWORKS } from '../config/index.ts'
import type { Send } from '../flow/action.ts'
import { nameOf } from '../keys/derive.ts'
import { sealingKey, signingKey } from '../keys/sign.ts'
import { approve, numberIn, prepareSend } from './index.ts'

const net = NETWORKS.testnet
const secret = new Uint8Array(32).fill(9)
const keys = { signing: signingKey(secret), sealing: sealingKey(secret) }
const guard = guardAddress(net.factory, nameOf(keys), 0, net.passphrase)
const owner = Keypair.random().publicKey()
const to = Keypair.random().publicKey()
const what: Send = { kind: 'send', coin: { id: 'native', code: 'XLM' }, amount: '9007199254740993', to }

function world(extra = false) {
  let blocks = 0
  const server = {
    getLatestLedger: async () => {
      blocks++
      return { sequence: 1000 }
    },
    simulateTransaction: async (t: Transaction) => {
      const op = t.operations[0]
      assert.equal(op?.type, 'invokeHostFunction')
      const tree = readCall(op.func)
      const auth = entry(approval(guard, tree, 1024))
      return { latestLedger: 1001, result: { auth: extra ? [auth, auth] : [auth] } }
    },
  } as unknown as rpc.Server
  const stellar: Stellar = { network: net, ask: (q) => q(server) }
  return { stellar, blocks: () => blocks }
}

test('a payment keeps every whole unit and names the chosen receiver and owner', async () => {
  const { stellar } = world()
  const prepared = await prepareSend(stellar, { guard, owner, what })
  const [, , calls] = prepared.tree.args.map(scValToNative) as [
    unknown,
    unknown,
    { args: unknown[]; contract: string }[],
  ]
  assert.deepEqual(calls[0]?.args, [guard, owner, to, 9007199254740993n])
  assert.equal(calls[0]?.contract, coinContract('native', net.passphrase))
})

test('another try keeps the payment number while its new approval gets a fresh end', async () => {
  const w = world()
  const number = { made: 900, random: new Uint8Array(16).fill(4) }
  const prepared = await prepareSend(w.stellar, { guard, owner, what, number })
  assert.equal(w.blocks(), 0)
  const job = approve(w.stellar, prepared, guard, keys, 1005)
  assert.equal(job.id, hex(number.random))
  assert.deepEqual(numberIn(job.proof), number)
  const { xdr } = await import('@stellar/stellar-sdk')
  const signed = readApproval(
    xdr.SorobanAuthorizationEntry.fromXdr(job.approvals[0] as string, 'base64'),
    net.passphrase,
  )
  assert.equal(signed?.until, 1005 + BLOCKS.approval)
  assert.equal(signed?.by, guard)
})

test('a dry run asking for another approval is refused before anything is signed', async () => {
  const { stellar } = world(true)
  await assert.rejects(prepareSend(stellar, { guard, owner, what }), Unexpected)
})
