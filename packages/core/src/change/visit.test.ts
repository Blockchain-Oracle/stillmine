/** Whether an address that was opened for a site is closed again. A wrong yes, and nobody would close it anymore. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Account, Keypair, Operation, TransactionBuilder, xdr } from '@stellar/stellar-sdk'
import type { Stellar } from '../chain/index.ts'
import { NETWORKS } from '../config/index.ts'
import { standsAt } from './index.ts'

const owner = Keypair.random()
/** The closing has number 500. */
const closing = new TransactionBuilder(new Account(owner.publicKey(), '499'), {
  fee: '100',
  networkPassphrase: NETWORKS.testnet.passphrase,
})
  .addOperation(Operation.setOptions({}))
  .setTimeout(0)
  .build()
  .toXDR()

const says = (seqNum: bigint, on: boolean) => {
  const key = xdr.SignerKey.signerKeyTypeEd25519(Keypair.random().rawPublicKey() as never)
  const account = {
    ...{ seqNum, balance: 0n, numSubEntries: 0, ext: { type: 'v0' } },
    ...{
      thresholds: { toBytes: () => [0, 1, 1, 2] },
      signers: on ? [new xdr.Signer({ key, weight: 1 })] : [],
    },
  }
  return {
    network: NETWORKS.testnet,
    ask: (q: (s: unknown) => unknown) => Promise.resolve(q({ getAccountEntry: async () => account })),
  } as unknown as Stellar
}
const at = (number: bigint, on: boolean) => standsAt(says(number, on), owner.publicKey(), { closing })

test('with a key on it, it’s open', async () => {
  assert.equal(await at(410n, true), 'open')
  assert.equal(await at(501n, true), 'open')
})
test('without one, only the closing’s own number says that it’s closed', async () => {
  // A server that's still at the block before it opened. This once counted as closed.
  assert.equal(await at(400n, false), 'before')
  assert.equal(await at(499n, false), 'before')
  assert.equal(await at(500n, false), 'shut')
  // Closed by another change, which always goes at least as far.
  assert.equal(await at(620n, false), 'shut')
})
