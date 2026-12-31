import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Keypair, type rpc, scValToNative, type Transaction, xdr } from '@stellar/stellar-sdk'
import { approval, entry, guardAddress, readCall, type Stellar } from '../chain/index.ts'
import { i128, list } from '../chain/value.ts'
import { NETWORKS, USDC } from '../config/index.ts'
import type { Swap } from '../flow/action.ts'
import { costsNow } from './exactly.ts'
import { prepareSwap } from './index.ts'

const net = NETWORKS.testnet
const guard = guardAddress(net.factory, 'ab'.repeat(32), 0, net.passphrase)
const owner = Keypair.random().publicKey()
const what: Swap = {
  kind: 'swap',
  coin: { id: 'native', code: 'XLM' },
  into: { id: USDC.testnet, code: 'USDC' },
  amount: '5000000000',
  gets: '9990000000',
  least: '1',
  moves: 100,
  route: list([]).toXdr('base64'),
}

function world(answer: xdr.ScVal) {
  const server = {
    getLatestLedger: async () => ({ sequence: 1000 }),
    simulateTransaction: async (t: Transaction) => {
      const op = t.operations[0]
      assert.equal(op?.type, 'invokeHostFunction')
      const tree = readCall(op.func)
      // The guard signs the transfer into the exchange as well.
      const [, coins] = tree.args.map(scValToNative) as [unknown, { coin: string }[]]
      const [, , calls] = tree.args.map(scValToNative) as [
        unknown,
        unknown,
        { contract: string; args: unknown[] }[],
      ]
      const { Address } = await import('@stellar/stellar-sdk')
      tree.inside = [
        {
          contract: coins[0]?.coin as string,
          function: 'transfer',
          args: [
            new Address(guard).toScVal(),
            new Address(calls[0]?.contract as string).toScVal(),
            i128(BigInt(what.amount)),
          ],
          inside: [],
        },
      ]
      return { latestLedger: 1001, result: { auth: [entry(approval(guard, tree, 1024))], retval: answer } }
    },
  } as unknown as rpc.Server
  const stellar: Stellar = { network: net, ask: (q) => q(server) }
  return stellar
}

test('the swap minimum comes from Stellar’s result rather than the exchange’s advertised price', async () => {
  const p = await prepareSwap(world(list([i128(0n), i128(200_0000000n)])), { guard, owner, what })
  assert.equal(p.what.gets, '2000000000')
  assert.equal(p.what.least, '1980000000')
  const [, coins, calls] = p.tree.args.map(scValToNative) as [
    unknown,
    { take: bigint; least: bigint }[],
    { args: unknown[] }[],
  ]
  assert.equal(coins[0]?.take, 5000000000n)
  assert.equal(coins[1]?.least, 1980000000n)
  assert.equal(calls[0]?.args[4], 1980000000n)
})

test('an exact purchase returns unused money and never approves more than the available amount', async () => {
  const exact = { ...what, costs: '4990000000', gets: '2000000000' }
  const p = await prepareSwap(world(list([i128(1_0000000n), i128(200_0000000n)])), {
    guard,
    owner,
    what: exact,
  })
  assert.equal(p.what.costs, '4990000000')
  assert.equal(p.what.amount, '5000000000')
  assert.equal(p.what.least, '2000000000')
  const [, , calls] = p.tree.args.map(scValToNative) as [
    unknown,
    unknown,
    { function: string; args: unknown[] }[],
  ]
  assert.equal(calls[0]?.function, 'swap_chained_strict_receive')
  assert.deepEqual(calls[0]?.args.slice(3), [2000000000n, 5000000000n])
})

test('a result that does not say what came back cannot invent a swap price', async () => {
  await assert.rejects(
    prepareSwap(world(xdr.ScVal.scvVoid()), { guard, owner, what }),
    /doesn’t say what it brings/,
  )
})

test('money returned for another reason is not mistaken for a cheaper exact purchase', () => {
  assert.deepEqual(costsNow(list([i128(50_0000000n), i128(0n)]), 500_0000000n, 100, 10_0000000n), {
    costs: '4600000000',
    amount: '4646000000',
  })
  assert.throws(() => costsNow(xdr.ScVal.scvVoid(), 500_0000000n, 100), /doesn’t say what it costs/)
})
