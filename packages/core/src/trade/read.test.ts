import assert from 'node:assert/strict'
import { type TestContext, test } from 'node:test'
import { scValToNative, xdr } from '@stellar/stellar-sdk'
import { i128, list, struct, symbol, u32 } from '../chain/value.ts'
import { NETWORKS } from '../config/index.ts'
import { worthAt } from './check.ts'
import { readTrades } from './read.ts'

const guard = 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC'
const u64 = (n: bigint) => xdr.ScVal.scvU64(n)
function records(c: TestContext, invalid = false) {
  let calls = 0
  c.mock.method(globalThis, 'fetch', async (_: unknown, init: RequestInit) => {
    const keys = (JSON.parse(String(init.body)) as { params: { keys: string[] } }).params.keys
    calls++
    const entries = keys.flatMap((raw) => {
      const key = xdr.LedgerKey.fromXdr(raw, 'base64')
      assert.equal(key.type, 'contractData')
      const name = key.value.key.type === 'scvVec' ? (scValToNative(key.value.key) as unknown[]) : []
      let val: xdr.ScVal | undefined
      if (name[0] === 'TraderPositions') val = list([u64(1n), u64(2n)])
      if (name[0] === 'FundingState') val = list([i128(200_000n), i128(100n)])
      if (name[0] === 'Position' && typeof name[1] === 'bigint')
        val = struct({
          id: u64(BigInt(name[1] as bigint)),
          asset: symbol('BTC'),
          collateral: i128(100_0000000n),
          size: i128(500_0000000n),
          entry_price: i128(invalid ? 0n : 100_0000000n),
          direction: u32(name[1] === 1n ? 0 : 1),
          leverage: u32(5),
          timestamp: u64(1_800_000_000n),
          entry_cumulative_funding: i128(0n),
          margin_mode: u32(0),
        })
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
    return Response.json({ result: { latestLedger: calls, entries } })
  })
}

test('funding paid by a long is received by a short and changes their actual withdrawable money', async (c) => {
  records(c)
  const result = await readTrades(NETWORKS.testnet, { guard })
  const long = result.open.find((p) => p.long)
  const short = result.open.find((p) => !p.long)
  assert.ok(long && short)
  assert.equal(worthAt(long, 100_0000000n), 90_0000000n)
  assert.equal(worthAt(short, 100_0000000n), 110_0000000n)
  assert.equal(long.coins, 5_0000000n)
  assert.equal(short.coins, -5_0000000n)
})

test('a position without a usable entry price is never shown as spendable trade money', async (c) => {
  records(c, true)
  const result = await readTrades(NETWORKS.testnet, { guard })
  assert.deepEqual(result.open, [])
})
