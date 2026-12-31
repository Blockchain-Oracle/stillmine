import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  Account,
  type FeeBumpTransaction,
  Keypair,
  Operation,
  type rpc,
  SorobanDataBuilder,
  TransactionBuilder,
  xdr,
} from '@stellar/stellar-sdk'
import {
  type AccountState,
  accepts,
  asOwner,
  asset,
  closing,
  coinContract,
  guardAddress,
  guardCalls,
  hex,
  hostFunction,
  ledgerKey,
  openings,
  type Stellar,
  strongKeys,
} from '@stillmine/core/chain'
import { address, bytes, choice, fromHex, list, struct } from '@stillmine/core/chain/value'
import { GUARD_CODES, NETWORKS, USDC } from '@stillmine/core/config'
import type { ChangePapers } from '@stillmine/core/server'
import type { Settings } from './settings.ts'

process.env.DATA = ':memory:'
const { limits } = await import('./settings.ts')
const { changes, wallets: stored } = await import('./store.ts')
const { Blocks } = await import('./carry/blocks.ts')
const { Ours } = await import('./carry/ours.ts')
const { Pool } = await import('./carry/pool.ts')
const { Changes } = await import('./changes.ts')
const { Wallets } = await import('./wallets.ts')

const net = NETWORKS.testnet
const turn = () => new Promise<void>((done) => setImmediate(done))
const code = GUARD_CODES[0] ?? assert.fail('No guard code')

async function world(p: { stored?: boolean; agreed?: boolean; failMiddle?: boolean } = {}) {
  const owner = Keypair.random().publicKey()
  const guard = guardAddress(net.factory, hex(Keypair.random().rawPublicKey()), 0, net.passphrase)
  const secret = new Uint8Array(32).fill(3)
  const ways = openings(owner, 8n, secret, net.passphrase)
  const next = openings(owner, 1108n, new Uint8Array(32).fill(4), net.passphrase)
  const coin = coinContract('native', net.passphrase)
  const instance = (at: string) => ledgerKey(at, xdr.ScVal.scvLedgerKeyContractInstance(), 'persistent')
  const renewals = Array.from({ length: 4 }, (_, i) => {
    const call = guardCalls(guard).renew(owner, [{ coin }], 2000 + i * 100)
    return new TransactionBuilder(new Account(owner, String(1108 + i)), {
      fee: '100',
      networkPassphrase: net.passphrase,
    })
      .addOperation(Operation.invokeHostFunction({ func: hostFunction(call), auth: [asOwner(call)] }))
      .setSorobanData(new SorobanDataBuilder().setReadOnly([instance(guard), instance(coin)]).build())
      .setLedgerbounds(1100 + i * 100, 0)
      .setTimeout(0)
      .build()
  })
  const paper = (id: string) => ({ kind: 'approved' as const, id, weight: 2 })
  const locked: AccountState = {
    sequence: 8n,
    oldKey: 0,
    thresholds: [1, 1, 2],
    signers: [ways.first, ways.spare].map((t) => paper(hex(t.hash()))),
    xlm: 100_0000000n,
    offered: 0n,
    things: 6,
  }
  const during = { owner, ways, secret, account: locked, passphrase: net.passphrase }
  const middle = accepts({ ...during, at: 0, coin: asset(USDC.testnet) })
  const end = closing({ ...during, renewals, next })
  const after = [...renewals, next.first, next.spare].map((t) => hex(t.hash()))
  const papers: ChangePapers = {
    guard,
    opening: ways.first.toXdr(),
    spare: ways.spare.toXdr(),
    middle: [middle.toXdr()],
    closing: end.toXdr(),
    renewals: renewals.map((t) => t.toXdr()),
  }
  const id = hex(end.hash())
  let account = p.agreed === false ? { ...locked, signers: [paper('aa'.repeat(32))] } : locked
  const sent: FeeBumpTransaction[] = []
  let ledger = 1000
  const failed = new Set<string>()
  const server = {
    getLedgerEntries: async (...asked: xdr.LedgerKey[]) => ({
      latestLedger: ledger,
      entries:
        asked[0]?.type === 'account'
          ? asked.map((k) => ({
              val: {
                type: 'account',
                value: {
                  accountId: k.type === 'account' && k.value.accountId,
                  seqNum: 10n,
                },
              },
            }))
          : [
              {
                val: {
                  type: 'contractData',
                  value: {
                    val: {
                      type: 'scvContractInstance',
                      value: {
                        executable: {
                          type: 'contractExecutableWasm',
                          value: { toBytes: () => fromHex(code) },
                        },
                        storage: [{ key: choice('Owner'), val: address(owner) }],
                      },
                    },
                  },
                },
              },
              {
                val: {
                  type: 'contractData',
                  value: {
                    val: list(
                      p.stored === false
                        ? []
                        : [
                            // Only the id is read here; the server never opens the safe.
                            struct({
                              id: bytes(fromHex(hex(next.first.hash()))),
                              opening: bytes(new Uint8Array()),
                              secrets: xdr.ScVal.scvMap([]),
                            }),
                          ],
                    ),
                  },
                },
              },
            ],
    }),
    getAccountEntry: async (who: string) =>
      who !== owner
        ? { seqNum: 10n }
        : {
            seqNum: account.sequence,
            balance: account.xlm,
            numSubEntries: account.things,
            thresholds: { toBytes: () => new Uint8Array([account.oldKey, ...account.thresholds]) },
            ext: { type: 'v0' },
            signers: account.signers.map((s) => ({
              weight: s.weight,
              key:
                s.kind === 'key'
                  ? xdr.SignerKey.signerKeyTypeEd25519(fromHex(s.id))
                  : xdr.SignerKey.signerKeyTypePreAuthTx(fromHex(s.id)),
            })),
          },
    getLatestLedger: async () => ({ sequence: ledger++ }),
    sendTransaction: async (t: FeeBumpTransaction) => {
      assert.equal(changes.get('testnet', id)?.state, 'running')
      sent.push(t)
      const hash = hex(t.innerTransaction.hash())
      if (hash === hex(ways.first.hash()))
        account = {
          ...locked,
          sequence: 108n,
          signers: strongKeys(secret).map((k) => ({ kind: 'key', id: hex(k.rawPublicKey()), weight: 2 })),
        }
      else if (hash === hex(middle.hash())) {
        account = { ...account, sequence: BigInt(middle.sequence) }
        if (p.failMiddle) failed.add(hex(t.hash()))
      } else if (hash === id)
        account = { ...locked, sequence: BigInt(end.sequence), signers: after.map(paper) }
      return { status: 'PENDING', hash: hex(t.hash()) }
    },
    getTransaction: async (hash: string) => ({
      status: failed.has(hash) ? 'FAILED' : 'SUCCESS',
      latestLedger: ledger,
      ledger,
      resultXdr: { feeCharged: 100n, toJson: () => 'failed' },
    }),
  } as unknown as rpc.Server
  const stellar: Stellar = { network: net, ask: (q) => q(server) }
  const main = Keypair.random()
  const pool = new Pool(stellar, main.secret(), 2)
  await pool.ready(new Set())
  const settings: Settings = {
    ...limits.testnet,
    network: 'testnet',
    secret: main.secret(),
    apart: 100,
    deposit: 0n,
    changes: { each: 50_0000000, all: 2000_0000000, strangers: 500_0000000 },
  }
  const ours = new Ours(stellar, pool, new Blocks(stellar), settings)
  const wallets = new Wallets(ours, settings)
  const runner = new Changes({ ours, wallets, settings })
  return { runner, settings, papers, owner, guard, id, sent }
}

test('a locked address is never opened before Stellar shows its next safe', async (c) => {
  c.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 1_800_000_000_000 })
  const w = await world({ stored: false })
  const answer = await w.runner.take(w.papers)
  assert.equal(!answer.ok && answer.reason.detail, 'The guard has no way back in yet')
  assert.equal(changes.get('testnet', w.id), undefined)
  assert.deepEqual(w.sent, [])
})

test('papers the locked account never agreed to cannot spend our gas', async (c) => {
  c.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 1_800_000_000_000 })
  const w = await world({ agreed: false })
  const answer = await w.runner.take(w.papers)
  assert.equal(!answer.ok && answer.reason.detail, 'This account didn’t agree to that')
  assert.equal(changes.get('testnet', w.id), undefined)
  assert.deepEqual(w.sent, [])
})

test('each change budget is checked before papers are accepted or gas is spent', async (c) => {
  c.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 1_800_000_000_000 })
  for (const budget of ['each', 'all', 'strangers'] as const) {
    const w = await world()
    w.settings.changes[budget] = 0
    const answer = await w.runner.take(w.papers)
    assert.equal(!answer.ok && answer.reason.code, 'limit', budget)
    assert.equal(changes.get('testnet', w.id), undefined)
    assert.deepEqual(w.sent, [])
  }
})

test('a failed middle step still closes the address and discards its sensitive papers', async (c) => {
  c.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 1_800_000_000_000 })
  const w = await world({ failMiddle: true })
  stored.made('testnet', w.guard)
  stored.protects('testnet', w.guard, w.owner)
  stored.locked('testnet', w.owner, w.guard)
  assert.deepEqual(await w.runner.take(w.papers), { ok: true })
  assert.deepEqual(changes.get('testnet', w.id)?.papers, w.papers)
  for (let i = 0; i < 10; i++) {
    await turn()
    c.mock.timers.tick(800)
  }
  await turn()
  assert.equal(w.runner.told(w.id)?.state, 'closed')
  assert.equal(changes.get('testnet', w.id)?.papers, undefined)
  assert.equal(changes.get('testnet', w.id)?.most, 300)
  assert.equal(w.sent.length, 3)
  assert.equal(hex(w.sent[2]?.innerTransaction.hash() ?? new Uint8Array()), w.id)
})
