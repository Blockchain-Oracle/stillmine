import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Address, Keypair, type rpc, xdr } from '@stellar/stellar-sdk'
import { NETWORKS } from '../config/index.ts'
import { nameOf } from '../keys/derive.ts'
import { sealingKey, signingKey } from '../keys/sign.ts'
import { codeKey, rest } from './awake.ts'
import { openings } from './change.ts'
import { coinContract } from './coin.ts'
import { MOST } from './guard.ts'
import { notReady } from './ready.ts'
import { makeSafe, safeValue } from './safe.ts'
import type { Stellar } from './stellar.ts'
import { address, bytes, fromHex, hex, i128, list, struct, symbol, u32 } from './value.ts'

const net = NETWORKS.testnet
const owner = Keypair.fromRawEd25519Seed(new Uint8Array(32).fill(1)).publicKey()
const guard = coinContract('native', net.passphrase)
const keys = {
  signing: signingKey(new Uint8Array(32).fill(2)),
  sealing: sealingKey(new Uint8Array(32).fill(2)),
}
const key = nameOf(keys)
const secret = new Uint8Array(32).fill(3)
const ways = openings(owner, 5n, secret, net.passphrase)
const safe = makeSafe(ways, secret, [{ key, to: keys.sealing.publicKey }])
const ready = {
  guard,
  owner,
  keys: [key],
  sealing: keys.sealing,
  grants: [{ coin: guard }],
  until: 9000,
  ways,
}

function world(
  more: {
    owner?: string
    keys?: string[]
    amount?: bigint
    until?: number
    safe?: typeof safe
    absent?: boolean
  } = {},
): Stellar {
  const server = {
    getLedgerEntries: async (...asked: xdr.LedgerKey[]) => {
      const permissions =
        asked[0]?.type === 'contractData' &&
        asked[0].value.durability === xdr.ContractDataDurability.temporary
      const entries = permissions
        ? [
            {
              val: {
                type: 'contractData',
                value: {
                  contract: new Address(guard).toScAddress(),
                  val: struct({
                    amount: i128(more.amount ?? MOST),
                    live_until_ledger: u32(more.until ?? 9000),
                  }),
                },
              },
            },
          ]
        : more.absent
          ? []
          : [
              {
                val: {
                  type: 'contractData',
                  value: {
                    val: {
                      type: 'scvContractInstance',
                      value: {
                        executable: { type: 'contractExecutableStellarAsset' },
                        storage: [
                          { key: list([symbol('Owner')]), val: address(more.owner ?? owner) },
                          {
                            key: list([symbol('Keys')]),
                            val: list((more.keys ?? [key]).map((k) => bytes(fromHex(k)))),
                          },
                        ],
                      },
                    },
                  },
                },
              },
              { val: { type: 'contractData', value: { val: list([safeValue(more.safe ?? safe)]) } } },
            ]
      return { latestLedger: 100, entries }
    },
  } as unknown as rpc.Server
  return { network: net, ask: (q) => q(server) }
}

test('the old key can go off only after the guard holds a way back which this device can open', async () => {
  assert.deepEqual(await notReady(world(), ready), [])
})

test('another owner or another key list stops the last step of the switch', async () => {
  const other = Keypair.fromRawEd25519Seed(new Uint8Array(32).fill(4)).publicKey()
  assert.deepEqual(await notReady(world({ owner: other, keys: [key, 'aa'.repeat(32)] }), ready), [
    'The guard protects another address',
    'The guard has other keys',
  ])
})

test('a permission one unit too small or one block too short leaves the old key on', async () => {
  for (const changed of [{ amount: MOST - 1n }, { until: 8999 }])
    assert.deepEqual(await notReady(world(changed), ready), [`The guard can't move ${guard}`])
})

test('a safe for a different opening never counts as the next way back in', async () => {
  assert.deepEqual(await notReady(world({ safe: { ...safe, id: 'ab'.repeat(32) } }), ready), [
    'The opening is not in the guard',
  ])
})

test('a safe which cannot be opened by this device stops the switch', async () => {
  const other = sealingKey(new Uint8Array(32).fill(4))
  assert.deepEqual(await notReady(world(), { ...ready, sealing: other }), ['This device can’t open the safe'])
})

test('a missing guard leaves the ordinary key on rather than trusting the server', async () => {
  assert.deepEqual(await notReady(world({ absent: true }), ready), ['There is no guard'])
})

test('waking a signed renewal separates sleeping entries from those about to sleep', async () => {
  const keys = [1, 2, 3, 4].map((n) => codeKey(n.toString(16).repeat(64)))
  const server = {
    getLedgerEntries: async () => ({
      latestLedger: 100,
      entries: keys.map((key, i) => ({ key, liveUntilLedgerSeq: [100, 101, 819, 820][i] })),
    }),
  } as unknown as rpc.Server
  const stellar: Stellar = { network: net, ask: (q) => q(server) }
  const r = await rest(stellar, keys)
  assert.deepEqual(
    r.asleep.map((k) => hex(k.toXdr())),
    keys.slice(0, 1).map((k) => hex(k.toXdr())),
  )
  assert.deepEqual(
    r.tired.map((k) => hex(k.toXdr())),
    keys.slice(1, 3).map((k) => hex(k.toXdr())),
  )
})
