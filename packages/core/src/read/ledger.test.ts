import assert from 'node:assert/strict'
import { afterEach, mock, test } from 'node:test'
import { Asset, Keypair, rpc, xdr } from '@stellar/stellar-sdk'
import { NETWORKS, USDC } from '../config/index.ts'
import { ReadError, readAccount } from './index.ts'

const real = globalThis.fetch
afterEach(() => {
  globalThis.fetch = real
  mock.restoreAll()
})

const me = Keypair.fromRawEd25519Seed(new Uint8Array(32).fill(9))
const accountId = me.xdrPublicKey()
const EURC = `EURC:${Keypair.fromRawEd25519Seed(new Uint8Array(32).fill(7)).publicKey()}`
const lineOf = (id: string) => {
  const [code = '', issuer = ''] = id.split(':')
  return new Asset(code, issuer).toTrustLineXdrObject()
}
const holding = (id: string, balance: bigint) =>
  xdr.LedgerEntryData.trustline(
    new xdr.TrustLineEntry({
      ...{ accountId, asset: lineOf(id), balance, limit: 10n ** 18n, flags: 1 },
      ext: xdr.TrustLineEntryExt.v0(),
    }),
  )
/** An address with 12 XLM, some USDC, and EURC that only its history tells of. `things`: how many Stellar counts there. */
function stellar(things: number, history: object[]) {
  const account = xdr.LedgerEntryData.account(
    new xdr.AccountEntry({
      ...{
        accountId,
        balance: 120_000_000n,
        seqNum: 5n,
        numSubEntries: things,
        inflationDest: null,
        flags: 0,
      },
      ...{ homeDomain: '', thresholds: new xdr.Thresholds(new Uint8Array([0, 1, 1, 1])), signers: [] },
      ext: xdr.AccountEntryExt.v0(),
    }),
  )
  const all = new Map([
    [USDC.testnet, holding(USDC.testnet, 35_000_000n)],
    [EURC, holding(EURC, 70_000_000n)],
  ])
  mock.method(rpc.Server.prototype, 'getLedgerEntries', async (...keys: xdr.LedgerKey[]) => {
    const asked = new Set(keys.map((k) => k.toXdr('base64')))
    const found = [...all].filter(([id]) =>
      asked.has(
        xdr.LedgerKey.trustline(new xdr.LedgerKeyTrustLine({ accountId, asset: lineOf(id) })).toXdr('base64'),
      ),
    )
    return { latestLedger: 77, entries: [account, ...found.map(([, val]) => val)].map((val) => ({ val })) }
  })
  globalThis.fetch = (async (url: string | URL | Request) =>
    String(url).includes('/operations')
      ? Response.json({ _embedded: { records: history } })
      : new Response('{}', { status: 500 })) as typeof fetch
}
const [code, issuer] = EURC.split(':')

test('with the account service down, the ledger says what is there, coins from the history too', async () => {
  stellar(2, [{ paging_token: '1', asset_code: code, asset_issuer: issuer }])
  const a = await readAccount(NETWORKS.testnet, me.publicKey())
  assert.deepEqual(
    a.coins.map((c) => [c.code, c.amount]),
    [
      ['XLM', '12'],
      ['USDC', '3.5'],
      ['EURC', '7'],
    ],
  )
  assert.equal(a.oldKey, false)
  assert.equal(a.block, 77)
})

test('a coin that can’t be found is said as an error, never as money that’s gone', async () => {
  stellar(2, [])
  await assert.rejects(
    readAccount(NETWORKS.testnet, me.publicKey()),
    (e) => e instanceof ReadError && e.problem === 'busy',
  )
})
