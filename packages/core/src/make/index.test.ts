import assert from 'node:assert/strict'
import { type TestContext, test } from 'node:test'
import { Keypair, type rpc, SorobanDataBuilder, type Transaction, xdr } from '@stellar/stellar-sdk'
import { asOwner, coinContract, guardCalls, MOST, readCall, type Stellar, safeValue } from '../chain/index.ts'
import { address, bytes, choice, fromHex, i128, list, read, struct, u32 } from '../chain/value.ts'
import { BLOCKS, FINISHES, FIRST_COINS, LOCK_LIFE, NETWORKS } from '../config/index.ts'
import { nameOf } from '../keys/derive.ts'
import { sealingKey, signingKey } from '../keys/sign.ts'
import { begin, finish, type Making, newSafe, Unfinished, undo } from './index.ts'

const net = NETWORKS.testnet
const secret = new Uint8Array(32).fill(7)
const keys = { signing: signingKey(secret), sealing: sealingKey(secret) }
const turn = () => new Promise<void>((done) => setImmediate(done))

interface Odd {
  stale?: boolean
  vanishes?: boolean
  locked?: boolean
  lost?: boolean
  /** Whose guard it is, when it isn't theirs. */
  whose?: string
  /** What the locked address lets in, when it isn't the safe. */
  letsIn?: string
}
function world(p: Odd = {}) {
  let making: Making
  let safe: ReturnType<typeof newSafe>
  let guardReads = 0
  let oldKey = p.locked ? 0 : 1
  const handed: string[] = []
  const locks: string[] = []
  const server = {
    getLedgerEntries: async (...asked: xdr.LedgerKey[]) => {
      const first = asked[0]
      if (first?.type === 'contractData' && first.value.durability === xdr.ContractDataDurability.temporary)
        return {
          latestLedger: 1000,
          entries: asked.map((k) => ({
            val: {
              type: 'contractData',
              value: {
                contract: k.type === 'contractData' && k.value.contract,
                val: struct({ amount: i128(MOST), live_until_ledger: u32(1000 + BLOCKS.lease) }),
              },
            },
          })),
        }
      const readsSafe = asked.some((k) => k.type === 'contractData' && k.value.key.type === 'scvVec')
      if (!readsSafe)
        return {
          latestLedger: 1000,
          entries: asked.map((key) => ({ key, val: { toXdr: () => new Uint8Array(10) } })),
        }
      guardReads++
      const kept = p.vanishes && guardReads > 1 ? newSafe({ stellar, owner: making.owner, keys }, 8n) : safe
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
                      { key: choice('Owner'), val: address(p.whose ?? making.owner) },
                      { key: choice('Keys'), val: list([bytes(fromHex(nameOf(keys)))]) },
                    ],
                  },
                },
              },
            },
          },
          { val: { type: 'contractData', value: { val: list([safeValue(kept)]) } } },
        ],
      }
    },
    getAccountEntry: async () => ({
      seqNum: oldKey ? 8n : 9n,
      balance: FINISHES,
      thresholds: { toBytes: () => new Uint8Array([oldKey, 1, 1, 2]) },
      ext: { type: 'v0' },
      numSubEntries: 6,
      signers: oldKey
        ? []
        : [{ key: xdr.SignerKey.signerKeyTypePreAuthTx(fromHex(p.letsIn ?? safe.id)), weight: 2 }],
    }),
    simulateTransaction: async (t: Transaction) => {
      const op = t.operations[0]
      assert.equal(op?.type, 'invokeHostFunction')
      const tree = readCall(op.func)
      const grants = FIRST_COINS.testnet.map((id) => ({ coin: coinContract(id, net.passphrase) }))
      const call = guardCalls(tree.contract).renew(making.owner, grants, read(tree.args[1] as xdr.ScVal))
      return {
        latestLedger: 1000,
        minResourceFee: '1000',
        result: { auth: [asOwner(call)] },
        transactionData: new SorobanDataBuilder(),
      }
    },
  } as unknown as rpc.Server
  const stellar: Stellar = { network: net, ask: (q) => q(server) }
  making = begin(stellar, keys, 1_800_000_000_000)
  safe = newSafe({ stellar, owner: making.owner, keys }, p.stale ? 8n : 9n)
  let saved: Making | undefined
  const ours = {
    hand: async (j: { call: string }) => {
      handed.push(j.call)
      return { type: 'happened' as const, block: 1000 }
    },
    ask: async () => undefined,
    lock: async (_: unknown, p: { lock: string }) => {
      assert.ok(guardReads >= 2, 'The safe must be read back before the old key signs')
      assert.ok((saved?.ends ?? 0) > Date.now(), 'Its possible arrival must be saved before handing it over')
      locks.push(p.lock)
      oldKey = 0
      if (lost) throw new Error('Lost answer after the switch landed')
      return { ok: true as const }
    },
  }
  const lost = p.lost
  const keep = async (m: Making) => {
    saved = m
  }
  return { stellar, ours, making, keep, locks, handed, reads: () => guardReads }
}

async function advance(c: TestContext, times: number) {
  for (let i = 0; i < times; i++) {
    await turn()
    c.mock.timers.tick(600)
  }
  await turn()
}

test('the safe is read from Stellar and the possible arrival saved before switching the old key off', async (c) => {
  c.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1_800_000_000_000 })
  const w = world()
  const done = finish({ stellar: w.stellar, server: w.ours as never, keys, making: w.making, keep: w.keep })
  await advance(c, 2)
  assert.deepEqual(await done, {})
  assert.equal(w.locks.length, 1)
  assert.equal(w.handed.length, 0)
})

test('a server saying a safe was stored cannot switch off the key while Stellar still has the old safe', async (c) => {
  c.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1_800_000_000_000 })
  const w = world({ stale: true })
  const done = finish({
    stellar: w.stellar,
    server: w.ours as never,
    keys,
    making: w.making,
    keep: w.keep,
  }).catch((e) => e)
  await advance(c, 110)
  assert.ok((await done) instanceof Unfinished)
  assert.equal(w.handed.length, 1)
  assert.equal(w.locks.length, 0)
})

test('a safe that disappears during the last read leaves the old key working', async (c) => {
  c.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1_800_000_000_000 })
  const w = world({ vanishes: true })
  const done = finish({
    stellar: w.stellar,
    server: w.ours as never,
    keys,
    making: w.making,
    keep: w.keep,
  }).catch((e) => e)
  await advance(c, 110)
  assert.ok((await done) instanceof Unfinished)
  assert.ok(w.reads() > 1)
  assert.equal(w.locks.length, 0)
})

test('failure to save the arrival window never hands the switch to the server', async (c) => {
  c.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1_800_000_000_000 })
  const w = world()
  const done = finish({
    stellar: w.stellar,
    server: w.ours as never,
    keys,
    making: w.making,
    keep: async () => {
      throw new Error('Device storage is full')
    },
  }).catch((e) => e)
  await advance(c, Math.ceil(LOCK_LIFE / 600) + 2)
  assert.ok((await done) instanceof Unfinished)
  assert.equal(w.locks.length, 0)
})

test('a lost server reply after the switch landed is finished by reading Stellar', async (c) => {
  c.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1_800_000_000_000 })
  const w = world({ lost: true })
  const done = finish({ stellar: w.stellar, server: w.ours as never, keys, making: w.making, keep: w.keep })
  await advance(c, 2)
  assert.deepEqual(await done, {})
  assert.equal(w.locks.length, 1)
})

test('opening the page again after a landed switch never sends another switch', async (c) => {
  c.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1_800_000_000_000 })
  const w = world({ locked: true })
  assert.deepEqual(await finish({ stellar: w.stellar, server: w.ours as never, keys, making: w.making }), {})
  assert.deepEqual(w.locks, [])
  assert.deepEqual(w.handed, [])
})

test('a wallet isn’t called ready when its key is off and nobody has shown that they can get in', async (c) => {
  c.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1_800_000_000_000 })
  const stranger = Keypair.fromRawEd25519Seed(new Uint8Array(32).fill(9)).publicKey()
  // Somebody else's guard at that address, or an address that lets in a transaction we never made.
  for (const odd of [{ whose: stranger }, { letsIn: 'ab'.repeat(32) }]) {
    const w = world({ locked: true, ...odd })
    const done = finish({ stellar: w.stellar, server: w.ours as never, keys, making: w.making }).catch(
      (e) => e,
    )
    await advance(c, 2)
    const said = await Promise.race([done, turn().then(() => 'still trying')])
    assert.ok(said instanceof Unfinished, Object.keys(odd).join())
    assert.deepEqual(said.reason, { code: 'not-allowed', detail: 'off' })
    assert.deepEqual([w.handed, w.locks], [[], []])
  }
})

test('undo waits until every handed approval has expired without even asking Stellar', async (c) => {
  c.mock.timers.enable({ apis: ['Date'], now: 1_800_000_000_000 })
  const stellar: Stellar = { network: net, ask: async () => assert.fail('An approval can still land') }
  const making = { ...begin(stellar, keys, Date.now()), ends: Date.now() + 1 }
  assert.equal(await undo({ stellar, keys, making }), 'too-early')
})
