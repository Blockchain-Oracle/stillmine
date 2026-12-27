/** Shared by the testnet proofs: money, a paying account, and a log that shows every transaction. */
import { Asset, Keypair, type Transaction, type xdr } from '@stellar/stellar-sdk'
import {
  type Approval,
  approval,
  block,
  carry,
  connect,
  payFor,
  readAccount,
  send,
  type Tree,
  withQuantumKey,
} from '../src/chain/index.ts'
import { BLOCKS, NETWORKS } from '../src/config/index.ts'
import { type KeyPair, nameOf } from '../src/keys/derive.ts'
import { sealingKey, signingKey } from '../src/keys/sign.ts'

export const net = NETWORKS.testnet
export const stellar = connect(net)
export const XLM = Asset.native().contractId(net.passphrase)
export const ONE = 10_000_000n

const start = Date.now()
export const log = (who: string, what: string, hash = '') =>
  console.log(`${((Date.now() - start) / 1000).toFixed(0).padStart(3)}s ${who.padEnd(3)} ${what} ${hash}`)

export async function fund(key = Keypair.random()) {
  for (let i = 0; i < 4; i++) {
    const r = await fetch(`${net.friendbot}?addr=${key.publicKey()}`)
    if (r.ok) return key
    await new Promise((d) => setTimeout(d, 1000))
  }
  throw new Error('Testnet gave no money')
}

/** One paying account. Its transactions go one after another. */
export class Payer {
  readonly key: Keypair
  private queue: Promise<unknown> = Promise.resolve()
  constructor(key: Keypair) {
    this.key = key
  }
  private next<T>(job: (number: bigint) => Promise<T>): Promise<T> {
    const run = this.queue.then(async () =>
      job((await readAccount(stellar, this.key.publicKey())).sequence + 1n),
    )
    this.queue = run.catch(() => {})
    return run
  }
  call = (call: Tree, approved: xdr.SorobanAuthorizationEntry[] = []) =>
    this.next(async (n) => send(stellar, await carry(stellar, this.key, n, call, approved)))
  /** Anything else it signs itself. */
  make = (build: (number: bigint) => Promise<Transaction>) =>
    this.next(async (n) => send(stellar, await build(n)))
  /** Fee payment needs none of our own numbers. */
  waiting = (t: Parameters<typeof payFor>[2]) => send(stellar, payFor(stellar, this.key, t))
}

/** Someone's passkey bytes, and the two keys they always make. */
export class Person {
  readonly signing: KeyPair
  readonly sealing: KeyPair
  readonly name: string
  constructor(secret = crypto.getRandomValues(new Uint8Array(32))) {
    this.signing = signingKey(secret)
    this.sealing = sealingKey(secret)
    this.name = nameOf(this)
  }
  get reader() {
    return { key: this.name, to: this.sealing.publicKey }
  }
  async approve(guard: string, tree: Tree, until?: number) {
    const a: Approval = approval(guard, tree, until ?? (await block(stellar)) + BLOCKS.approval)
    return withQuantumKey(a, this, net.passphrase)
  }
}

export function must(what: string, ok: boolean) {
  if (!ok) throw new Error(`Not true: ${what}`)
}

/** Fails if Stellar says yes. Gives back its reason. */
export async function refused(what: string, attempt: Promise<unknown>): Promise<Error & { code?: number }> {
  try {
    await attempt
  } catch (e) {
    if ((e as Error).name === 'Refused') return e as Error
    throw e
  }
  throw new Error(`Should have been refused: ${what}`)
}
