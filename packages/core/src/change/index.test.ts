import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sha256 } from '@noble/hashes/sha2.js'
import { Keypair, type rpc, SorobanDataBuilder, Transaction, xdr } from '@stellar/stellar-sdk'
import {
  asOwner,
  coinContract,
  guardAddress,
  guardCalls,
  hex,
  MOST,
  makeSafe,
  openings,
  readCall,
  readSafe,
  type Safe,
  type Stellar,
  safeValue,
} from '../chain/index.ts'
import { address, bytes, choice, fromHex, i128, list, read, struct, u32 } from '../chain/value.ts'
import { BLOCKS, NETWORKS, TIME } from '../config/index.ts'
import type { Job } from '../flow/action.ts'
import { nameOf } from '../keys/derive.ts'
import { sealingKey, signingKey } from '../keys/sign.ts'
import type { ChangePapers } from '../server/index.ts'
import { change } from './index.ts'

const net = NETWORKS.testnet
const device = (n: number) => ({
  signing: signingKey(new Uint8Array(32).fill(n)),
  sealing: sealingKey(new Uint8Array(32).fill(n)),
})
const [keys, other] = [device(1), device(2)] as const
const turn = () => new Promise<void>((done) => setImmediate(done))

function world() {
  const owner = Keypair.random().publicKey()
  const guard = guardAddress(net.factory, nameOf(keys), 0, net.passphrase)
  const coin = coinContract('native', net.passphrase)
  const secret = new Uint8Array(32).fill(3)
  const ways = openings(owner, 8n, secret, net.passphrase)
  const safes = [
    makeSafe(
      ways,
      secret,
      [keys, other].map((k) => ({ key: nameOf(k), to: k.sealing.publicKey })),
    ),
  ]
  let names = [nameOf(keys), nameOf(other)]
  let sequence = 8n
  let agreed = [ways.first, ways.spare].map((t) => hex(t.hash()))
  let pending: Safe | undefined
  let kept = ''
  let handed = 0
  let changes = 0
  const server = {
    getLatestLedger: async () => ({ sequence: 1000 }),
    getAccountEntry: async () => ({
      seqNum: sequence,
      balance: 100_0000000n,
      numSubEntries: 6,
      thresholds: { toBytes: () => new Uint8Array([0, 1, 1, 2]) },
      ext: { type: 'v0' },
      signers: agreed.map((id) => ({
        key: { type: 'signerKeyTypePreAuthTx', value: { toBytes: () => fromHex(id) } },
        weight: 2,
      })),
    }),
    getLedgerEntries: async (...asked: xdr.LedgerKey[]) => {
      const first = asked[0]
      if (first?.type === 'contractData' && first.value.durability === xdr.ContractDataDurability.temporary)
        return {
          latestLedger: 1000,
          entries: asked.map((key) => ({
            key,
            val: {
              type: 'contractData',
              value: {
                contract: key.type === 'contractData' && key.value.contract,
                val: struct({ amount: i128(MOST), live_until_ledger: u32(1000 + BLOCKS.lease) }),
              },
            },
          })),
        }
      const name = first?.type === 'contractData' ? read<unknown[]>(first.value.key) : []
      if (Array.isArray(name) && name[0] === 'Reader')
        return {
          latestLedger: 1000,
          entries: asked.map((key) => ({
            key,
            val: {
              type: 'contractData',
              value: {
                key: key.type === 'contractData' && key.value.key,
                val: struct({
                  key: bytes(sha256(keys.signing.publicKey)),
                  to: bytes(keys.sealing.publicKey),
                }),
              },
            },
          })),
        }
      const readsSafe = asked.some((key) => key.type === 'contractData' && key.value.key.type === 'scvVec')
      if (!readsSafe)
        return {
          latestLedger: 1000,
          entries: asked.map((key) => ({ key, val: { toXdr: () => new Uint8Array(10) } })),
        }
      return {
        latestLedger: 1000,
        entries: [
          {
            val: {
              type: 'contractData',
              value: {
                val: {
                  type: 'scvContractInstance',
                  value: {
                    executable: { type: 'contractExecutableStellarAsset' },
                    storage: [
                      { key: choice('Owner'), val: address(owner) },
                      { key: choice('Keys'), val: list(names.map((k) => bytes(fromHex(k)))) },
                    ],
                  },
                },
              },
            },
          },
          { val: { type: 'contractData', value: { val: list(safes.map(safeValue)) } } },
        ],
      }
    },
    simulateTransaction: async (t: Transaction) => {
      const op = t.operations[0]
      assert.equal(op?.type, 'invokeHostFunction')
      const tree = readCall(op.func)
      const call = guardCalls(guard).renew(owner, [{ coin }], read(tree.args[1] as xdr.ScVal))
      return {
        minResourceFee: '1000',
        result: { auth: [asOwner(call)] },
        transactionData: new SorobanDataBuilder(),
      }
    },
  } as unknown as rpc.Server
  const stellar: Stellar = { network: net, ask: (q) => q(server) }
  const ours = {
    permissions: async () => ({ given: [] }),
    hand: async (job: Job) => {
      assert.ok(kept, 'The closing must be saved before any approval leaves')
      const tree = readCall(xdr.HostFunction.fromXdr(job.call, 'base64'))
      assert.equal(tree.function, 'keep_only')
      pending = readSafe(tree.args[2] as xdr.ScVal)
      handed++
      return { type: 'happened' as const, block: 1000 }
    },
    ask: async () => ({ type: 'happened' as const, block: 1000 }),
    change: async (_: unknown, p: ChangePapers) => {
      assert.ok(pending)
      const next = pending.id
      assert.ok(
        safes.some((s) => s.id === next),
        'Stellar must hold the new safe first',
      )
      const closing = new Transaction(p.closing, net.passphrase)
      assert.equal(hex(closing.hash()), kept)
      sequence = BigInt(closing.sequence)
      agreed = closing.operations.flatMap((o) =>
        o.type === 'setOptions' && o.signer && 'preAuthTx' in o.signer && Number(o.signer.weight) > 0
          ? [hex(o.signer.preAuthTx as Uint8Array)]
          : [],
      )
      changes++
      return { ok: true as const }
    },
  }
  const fetch: typeof globalThis.fetch = async (url) => {
    const path = new URL(String(url)).pathname
    const body = path.endsWith('/transactions')
      ? { _embedded: { records: [] } }
      : {
          sequence: String(sequence),
          subentry_count: 6,
          num_sponsoring: 0,
          num_sponsored: 0,
          signers: [],
          balances: [{ asset_type: 'native', balance: '100.0000000' }],
          last_modified_ledger: 1000,
        }
    return new Response(JSON.stringify(body), { headers: { 'latest-ledger': '1000' } })
  }
  const args = {
    stellar,
    server: ours as never,
    keys,
    wallet: { network: 'testnet' as const, owner, guard },
    want: { kind: 'remove' as const, keys: [nameOf(other)], keep: [nameOf(keys)] },
    keep: async (id: string) => {
      kept = id
    },
  }
  return {
    args,
    fetch,
    handed: () => handed,
    changes: () => changes,
    land: () => {
      assert.ok(pending)
      safes.push(pending)
      names = [nameOf(keys)]
    },
  }
}

test('a change waits for the safe on Stellar before handing over the papers that open the address', async (c) => {
  c.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1_800_000_000_000 })
  const w = world()
  c.mock.method(globalThis, 'fetch', w.fetch)
  const done = change(w.args)
  await turn()
  assert.equal(w.handed(), 1)
  c.mock.timers.tick(700)
  await turn()
  assert.equal(w.changes(), 0)
  w.land()
  for (let i = 0; i < 4; i++) {
    c.mock.timers.tick(700)
    await turn()
  }
  c.mock.timers.tick(TIME.block)
  await turn()
  await done
  assert.equal(w.changes(), 1)
  assert.equal(w.handed(), 1)
})

test('a closing that cannot be saved never hands out an approval or opens the address', async (c) => {
  c.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1_800_000_000_000 })
  const w = world()
  c.mock.method(globalThis, 'fetch', w.fetch)
  await assert.rejects(
    change({
      ...w.args,
      keep: async () => {
        throw new Error('Storage is full')
      },
    }),
    /Storage is full/,
  )
  assert.equal(w.handed(), 0)
  assert.equal(w.changes(), 0)
})
