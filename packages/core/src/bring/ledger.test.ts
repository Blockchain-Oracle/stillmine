import assert from 'node:assert/strict'
import { afterEach, mock, test } from 'node:test'
import { Keypair, rpc, xdr } from '@stellar/stellar-sdk'
import { connect } from '../chain/stellar.ts'
import { NETWORKS } from '../config/index.ts'
import { nowFromLedger } from './ledger.ts'

const real = globalThis.fetch
afterEach(() => {
  globalThis.fetch = real
  mock.restoreAll()
})

const me = Keypair.fromRawEd25519Seed(new Uint8Array(32).fill(9))
const accountId = me.xdrPublicKey()
const [HERE, GONE] = ['11', '22'].map((x) => `00000000${x.repeat(32)}`) as [string, string]
const waits = (id: string) => ({
  ...{ type: 'claimable_balance_claimant_created', balance_id: id, asset: 'native', amount: '5.0000000' },
  ...{ predicate: { unconditional: true }, paging_token: id },
})

/** An address with 12 XLM. `things`: how many Stellar counts there. The ledger still has one of the two it was sent. */
function stellar(things: number, operations: object[] = []) {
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
      ...{ homeDomain: '', thresholds: new xdr.Thresholds(new Uint8Array([1, 0, 0, 0])), signers: [] },
      ext: xdr.AccountEntryExt.v0(),
    }),
  )
  const waiting = (id: string) => ({
    type: 'claimableBalance',
    value: { balanceId: xdr.ClaimableBalanceId.fromXdr(id, 'hex') },
  })
  mock.method(rpc.Server.prototype, 'getLedgerEntries', async (...keys: xdr.LedgerKey[]) => ({
    latestLedger: 77,
    entries: keys.flatMap((k) =>
      k.type === 'account'
        ? [{ val: account }]
        : k.type === 'claimableBalance' && k.value.balanceId.toXdr('hex') === HERE
          ? [{ val: waiting(HERE) }]
          : [],
    ),
  }))
  globalThis.fetch = (async (url: string | URL | Request) => {
    const records = String(url).includes('/operations')
      ? operations
      : String(url).includes('/effects') && [waits(HERE), waits(GONE)]
    return records ? Response.json({ _embedded: { records } }) : new Response('{}', { status: 500 })
  }) as typeof fetch
  return nowFromLedger(connect(NETWORKS.testnet), me.publicKey())
}

test('with the account service down, the ledger says what is on an address and what waits for it', async () => {
  const now = await stellar(0)
  assert.deepEqual(now?.raw.signers, [{ key: me.publicKey(), weight: 1, type: 'ed25519_public_key' }])
  assert.equal(now?.raw.balances[0]?.balance, '12')
  assert.deepEqual(
    now?.waiting.map((w) => w.id),
    [HERE],
  )
  assert.equal(now?.makes, false)
  assert.equal(now?.signsFor, undefined, 'nobody could say, so it does not say "none"')
})

test('whoever makes a coin is seen from what they did', async () => {
  const sent = { paging_token: '1', type: 'payment', asset_code: 'HATS', asset_issuer: me.publicKey() }
  assert.equal((await stellar(0, [sent]))?.makes, true)
})

test('something on it that cannot be found, such as an offer, is never passed over', async () => {
  assert.equal(await stellar(1), undefined)
})
