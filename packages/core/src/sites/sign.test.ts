/** Whether a signed paper is over. A wrong "nothing left" would make somebody pay again. */
import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { Account, Asset, Keypair, Operation, type rpc, TransactionBuilder, xdr } from '@stellar/stellar-sdk'
import type { Stellar } from '../chain/index.ts'
import { hex } from '../chain/value.ts'
import { NETWORKS } from '../config/index.ts'
import { look, sendIt } from './sign.ts'

const owner = Keypair.random().publicKey()
const site = Keypair.random()
const key = hex(site.rawPublicKey())
const sent = { hash: 'ab'.repeat(32), until: 2_000, key, block: 100 }

/** The address, with that key on it or not. */
const account = (on: boolean) => {
  const its = new xdr.Signer({
    key: xdr.SignerKey.signerKeyTypeEd25519(site.rawPublicKey() as never),
    weight: 1,
  })
  return { val: { type: 'account', value: { signers: on ? [its] : [], seqNum: 5n } } }
}
interface Says {
  status?: string
  time?: number
  block?: number
  oldest?: number
  on?: boolean
  read?: number
}
const says = ({ status = 'NOT_FOUND', time = 1_990, block = 110, oldest = 1, on = true, read = 110 }: Says) =>
  ({
    network: NETWORKS.testnet,
    ask: (q: (s: rpc.Server) => unknown) =>
      Promise.resolve(
        q({
          getTransaction: async () => ({
            status,
            latestLedgerCloseTime: String(time),
            ...{ latestLedger: block, oldestLedger: oldest },
          }),
          getLedgerEntries: async () => ({ entries: [account(on)], latestLedger: read }),
        } as unknown as rpc.Server),
      ),
  }) as Stellar
const at = (s: Says, p: Partial<typeof sent> = {}) => look(says(s), owner, { ...sent, ...p })

const real = globalThis.fetch
afterEach(() => {
  globalThis.fetch = real
})
const record = (status: number, body: object = {}) => {
  globalThis.fetch = async () => new Response(JSON.stringify(body), { status })
}

test('what Stellar has seen is what it is', async () => {
  assert.equal(await at({ status: 'SUCCESS', time: 9_999, on: false }), 'landed')
  assert.equal(await at({ status: 'FAILED' }), 'failed')
})
test('while it could still land, nobody says how it ended', async () => {
  assert.equal(await at({}), undefined)
  assert.equal(await at({ time: 2_000 }), undefined)
  assert.equal(await at({}, { until: 0 }), undefined)
})
test('it’s over once a block after its time has closed without it', async () =>
  assert.equal(await at({ time: 2_001 }), 'over'))
test('without an end, it’s over once its key is off the address', async () => {
  assert.equal(await at({ on: false }, { until: 0 }), 'over')
  assert.equal(await at({ on: false }, { until: 9_000_000 }), 'over')
})
test('a server that’s behind proves nothing about the key', async () => {
  // It hasn't even seen the address open yet.
  assert.equal(await at({ on: false, read: 99 }, { until: 0 }), undefined)
  // The paper was looked for in an older block than the one without the key.
  assert.equal(await at({ on: false, read: 120, block: 119 }, { until: 0 }), undefined)
})
test('one from before anything they remember is looked up in the public record', async () => {
  const old = { time: 900_000, oldest: 101 }
  record(200, { successful: true })
  assert.equal(await at(old), 'landed')
  record(200, { successful: false })
  assert.equal(await at(old), 'failed')
  record(404)
  assert.equal(await at(old), 'over')
  // The record doesn't answer, so nobody knows.
  record(500)
  assert.equal(await at(old), undefined)
})

const envelope = new TransactionBuilder(new Account(owner, '1'), {
  fee: '100',
  networkPassphrase: NETWORKS.testnet.passphrase,
})
  .addOperation(Operation.payment({ destination: owner, asset: Asset.native(), amount: '1' }))
  .setTimeout(60)
  .build()
  .toXdr()
/** One server after the other, as `connect` asks them. Nothing: that one didn't answer. */
const servers = (...all: (string | undefined)[]) => {
  const server = {
    sendTransaction: async () => {
      const status = all.shift()
      if (!status) throw new Error('timeout')
      return { status }
    },
  } as unknown as rpc.Server
  return {
    network: NETWORKS.testnet,
    ask: async (q: (s: rpc.Server) => Promise<unknown>) => q(server).catch(() => q(server)),
  } as Stellar
}
test('a refusal only counts if nobody else was asked before', async () => {
  assert.equal(await sendIt(servers('PENDING'), envelope), true)
  assert.equal(await sendIt(servers('DUPLICATE'), envelope), true)
  assert.equal(await sendIt(servers('ERROR'), envelope), false)
  // The first one may have passed it on before it went quiet. Then it landed, and the second says its number is used.
  assert.equal(await sendIt(servers(undefined, 'ERROR'), envelope), true)
  await assert.rejects(sendIt(servers(undefined, undefined), envelope))
})
