/** The accounts that carry actions. One action each until it's settled, so nothing ever queues behind a stuck one. */
import { hkdf } from '@noble/hashes/hkdf.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { Keypair, Operation, TransactionBuilder, xdr } from '@stellar/stellar-sdk'
import { type Stellar, send } from '@stillmine/core/chain'

export interface Carrier {
  n: number
  key: Keypair
  /** Its next transaction's number. */
  next: bigint
}

/** One XLM is the least an account may hold, and a little for nothing in particular. */
const HOLDS = '1.5'
const PER_TRANSACTION = 50

export class Pool {
  readonly main: Keypair
  private readonly stellar: Stellar
  private readonly all: Keypair[]
  private free: Carrier[] = []
  private queue: ((c: Carrier) => void)[] = []
  /** People whose wallet wasn't made through us. Anyone can make a hundred, so a few accounts are never theirs. */
  private others: ((c: Carrier) => void)[] = []
  private readonly kept: number

  constructor(stellar: Stellar, secret: string, count: number) {
    this.stellar = stellar
    this.kept = Math.ceil(count * 0.3)
    this.main = Keypair.fromSecret(secret)
    const seed = this.main.rawSecretKey()
    this.all = Array.from({ length: count }, (_, n) =>
      Keypair.fromRawEd25519Seed(
        hkdf(sha256, seed, undefined, new TextEncoder().encode(`stillmine/carrier/${n}/v1`), 32),
      ),
    )
  }

  /** Opens the missing ones. `busy` still have something under way from before a restart. */
  async ready(busy: Set<number>) {
    const numbers = await this.numbers()
    const missing = this.all.filter((_, n) => numbers[n] === undefined)
    for (let i = 0; i < missing.length; i += PER_TRANSACTION)
      await this.open(missing.slice(i, i + PER_TRANSACTION))
    const now = missing.length ? await this.numbers() : numbers
    this.all.forEach((key, n) => {
      if (!busy.has(n)) this.put({ n, key, next: (now[n] ?? 0n) + 1n })
    })
  }

  private async numbers(): Promise<(bigint | undefined)[]> {
    const keyOf = (k: Keypair) =>
      xdr.LedgerKey.account(new xdr.LedgerKeyAccount({ accountId: k.xdrAccountId() }))
    const { entries } = await this.stellar.ask((s) => s.getLedgerEntries(...this.all.map(keyOf)))
    const found = new Map(
      entries.flatMap((e) =>
        e.val.type === 'account'
          ? [[e.val.value.accountId.toXdr('base64'), e.val.value.seqNum] as const]
          : [],
      ),
    )
    return this.all.map((k) => found.get(k.xdrAccountId().toXdr('base64')))
  }

  private async open(keys: Keypair[]) {
    const account = await this.stellar.ask((s) => s.getAccount(this.main.publicKey()))
    const t = new TransactionBuilder(account, {
      fee: '10000',
      networkPassphrase: this.stellar.network.passphrase,
    }).setTimeout(60)
    for (const k of keys)
      t.addOperation(Operation.createAccount({ destination: k.publicKey(), startingBalance: HOLDS }))
    const built = t.build()
    built.sign(this.main)
    await send(this.stellar, built)
  }

  /** The next free one. When all are busy, first come, first served. */
  take(ours = true): Promise<Carrier> {
    const c = ours || this.free.length > this.kept ? this.free.shift() : undefined
    return c ? Promise.resolve(c) : new Promise((done) => (ours ? this.queue : this.others).push(done))
  }

  /** How many people are ahead of a new one. */
  get line() {
    return this.queue.length + this.others.length
  }

  private put(c: Carrier) {
    const next = this.queue.shift() ?? (this.free.length >= this.kept ? this.others.shift() : undefined)
    if (next) next(c)
    else this.free.push(c)
  }

  /** Hands it back. Its number is read again unless we know for sure where it stands. */
  async give(n: number, known?: bigint) {
    const key = this.all[n] as Keypair
    for (let next = known; ; ) {
      if (next !== undefined) return this.put({ n, key, next })
      next = await this.stellar
        .ask((s) => s.getAccountEntry(key.publicKey()))
        .then((a) => a.seqNum + 1n)
        .catch(() => undefined)
      if (next === undefined) await new Promise((done) => setTimeout(done, 2_000))
    }
  }
}
