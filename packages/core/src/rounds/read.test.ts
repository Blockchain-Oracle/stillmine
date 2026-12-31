import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Keypair, scValToNative, xdr } from '@stellar/stellar-sdk'
import { i128, list, struct, symbol, u32 } from '../chain/value.ts'
import { NETWORKS } from '../config/index.ts'
import { readMine, readPots } from './read.ts'

const guard = 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC'
const owner = Keypair.random().publicKey()
const round = { coin: 'BTC', minutes: 5, start: 1_800_000_000 } as const
const u64 = (n: number) => xdr.ScVal.scvU64(BigInt(n))
const of = list([symbol(round.coin), u32(round.minutes), u64(round.start)])

test('a bet paid between the list and the balances disappears instead of being counted twice', async (c) => {
  let calls = 0
  c.mock.method(globalThis, 'fetch', async (_: unknown, init: RequestInit) => {
    calls++
    const asked = JSON.parse(String(init.body)).params.keys as string[]
    const entries = asked.flatMap((raw) => {
      const key = xdr.LedgerKey.fromXdr(raw, 'base64')
      assert.equal(key.type, 'contractData')
      const [name, , who] = scValToNative(key.value.key) as unknown[]
      let val: xdr.ScVal | undefined
      if (name === 'In') val = list([of])
      if (name === 'Unpaid') {
        assert.equal((scValToNative(key.value.key) as unknown[])[1], owner)
        val = i128(12_3456789n)
      }
      if (name === 'Pot')
        val = struct({
          up: i128(100_0000000n),
          down: i128(200_0000000n),
          went: u32(1),
          from: i128(1n),
          to: i128(2n),
        })
      if (name === 'Stake') {
        assert.equal(who, guard)
        return []
      }
      return val
        ? [
            {
              xdr: xdr.LedgerEntryData.contractData(
                new xdr.ContractDataEntry({
                  ...key.value,
                  ext: new xdr.ExtensionPointV0(),
                  val,
                }),
              ).toXdr('base64'),
            },
          ]
        : []
    })
    return Response.json({ result: { latestLedger: 1000 + calls, entries } })
  })
  assert.deepEqual(await readMine(NETWORKS.testnet, { guard, owner }), {
    rounds: [],
    unpaid: 12_3456789n,
    block: 1002,
  })
})

test('an unreadable round cannot become an empty pot with no money in it', async (c) => {
  c.mock.method(globalThis, 'fetch', async () => new Response('', { status: 503 }))
  await assert.rejects(readPots(NETWORKS.testnet, [round]), /503/)
})

test('a round with no ledger record really is empty', async (c) => {
  c.mock.method(globalThis, 'fetch', async () =>
    Response.json({ result: { latestLedger: 1000, entries: [] } }),
  )
  assert.deepEqual(await readPots(NETWORKS.testnet, [round]), [{ up: 0n, down: 0n }])
})
