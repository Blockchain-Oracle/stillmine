import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Address, xdr } from '@stellar/stellar-sdk'
import { coinContract } from '../chain/index.ts'
import { choice, struct, u32 } from '../chain/value.ts'
import { LEND, NETWORKS, type NetworkId } from '../config/index.ts'
import { readPool } from './read.ts'

const GUARD = 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC'
const both = Object.keys(NETWORKS) as NetworkId[]

test('each coin goes by the contract that Stellar itself works out for it', () => {
  for (const id of both)
    for (const [coin, contract] of Object.entries(LEND[id].coins))
      assert.equal(contract, coinContract(coin, NETWORKS[id].passphrase))
  for (const id of both)
    for (const coin of [...LEND[id].lends, LEND[id].borrows]) assert.ok(LEND[id].coins[coin], coin)
})

const { persistent, temporary } = xdr.ContractDataDurability
const key = (contract: string, name: xdr.ScVal, durability = persistent) =>
  xdr.LedgerKey.contractData(
    new xdr.LedgerKeyContractData({
      contract: new Address(contract).toScAddress(),
      key: name,
      durability,
    }),
  ).toXdr('base64')

test('it asks for the same records that Stellar’s own library would', async (t) => {
  const { pool, coins } = LEND.testnet
  const of = (at: string, name: string, who: string) => key(at, choice(name, new Address(who).toScVal()))
  let asked: string[] = []
  t.mock.method(globalThis, 'fetch', async (_: string, init: RequestInit) => {
    asked = JSON.parse(String(init.body)).params.keys
    return Response.json({ result: { entries: [], latestLedger: 1 } })
  })
  await assert.rejects(readPool(NETWORKS.testnet, GUARD), /can’t be read/)
  assert.deepEqual(asked, [
    key(pool, xdr.ScVal.scvLedgerKeyContractInstance()),
    ...Object.values(coins).flatMap((c) => [
      of(pool, 'ResConfig', c),
      of(pool, 'ResData', c),
      of(c, 'Balance', pool),
    ]),
    of(pool, 'Positions', GUARD),
    key(
      pool,
      choice('Auction', struct({ auct_type: u32(0), user: new Address(GUARD).toScVal() })),
      temporary,
    ),
  ])
})
