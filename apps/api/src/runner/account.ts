/** One account that acts by itself, one transaction after another. */
import {
  Account,
  Keypair,
  Operation,
  type Transaction,
  TransactionBuilder,
  type xdr,
} from '@stellar/stellar-sdk'
import {
  coinContract,
  dryRun,
  hostFunction,
  type Landed,
  readAccount,
  type Stellar,
  send,
  type Tree,
} from '@stillmine/core/chain'
import { address, read } from '@stillmine/core/chain/value'

/** Seconds. A price from longer ago than this isn't worth acting on. */
const LIFE = 45

export class Acts {
  readonly stellar: Stellar
  readonly key: Keypair
  private last: Promise<unknown> = Promise.resolve()
  constructor(stellar: Stellar, key: Keypair) {
    this.stellar = stellar
    this.key = key
  }
  get address() {
    return this.key.publicKey()
  }

  private next<T>(job: (number: bigint) => Promise<T>): Promise<T> {
    const run = this.last.then(async () => job((await readAccount(this.stellar, this.address)).sequence + 1n))
    this.last = run.catch(() => undefined)
    return run
  }

  /** Asks a contract something. Nothing is sent. */
  readonly ask = async <T>(call: Tree): Promise<T> => {
    const { result } = await dryRun(this.stellar, this.address, call)
    if (!result) throw new Error(`${call.function} answered nothing`)
    return read<T>(result.retval)
  }
  /** How much of a coin it has, in smallest units, straight from the coin. */
  has = (coin: string): Promise<bigint> =>
    this.ask<bigint>({
      contract: coinContract(coin, this.stellar.network.passphrase),
      function: 'balance',
      args: [address(this.address)],
      inside: [],
    })
  /** Its own signature on the transaction is the approval, so what the dry run asks for goes in as it is. */
  call = (call: Tree): Promise<Landed> =>
    this.next(async (n) => {
      const draft = this.draft(n, '100000').addOperation(
        Operation.invokeHostFunction({ func: hostFunction(call), auth: [] }),
      )
      const ready = await this.stellar.ask((s) => s.prepareTransaction(draft.build()))
      ready.sign(this.key)
      return send(this.stellar, ready)
    })

  /** Everyday operations. `also`: whoever else has to sign them. */
  do = (operations: xdr.Operation[], also: Keypair[] = []): Promise<Landed> =>
    this.next(async (n) => {
      const t = this.draft(n, '10000')
      for (const o of operations) t.addOperation(o)
      const built = t.build()
      built.sign(this.key, ...also)
      return send(this.stellar, built)
    })
  make = (build: (number: bigint) => Promise<Transaction>): Promise<Landed> =>
    this.next(async (n) => send(this.stellar, await build(n)))

  private draft = (n: bigint, fee: string) =>
    new TransactionBuilder(new Account(this.address, (n - 1n).toString()), {
      fee,
      networkPassphrase: this.stellar.network.passphrase,
    }).setTimeout(LIFE)

  /** Testnet hands 10,000 XLM to any new address. Each of these hands them on to ours. */
  async collect(count: number) {
    const { friendbot } = this.stellar.network
    if (!friendbot) throw new Error('Nobody gives XLM away here')
    const ask = async (address: string) => {
      const r = await fetch(`${friendbot}?addr=${address}`, { signal: AbortSignal.timeout(20_000) })
      if (!r.ok) throw new Error(`Stellar’s giver said ${r.status}`)
    }
    const here = await readAccount(this.stellar, this.address).catch(() => undefined)
    if (!here) await ask(this.address)
    const one = async () => {
      const k = Keypair.random()
      await ask(k.publicKey())
      await new Acts(this.stellar, k).do([Operation.accountMerge({ destination: this.address })])
    }
    let got = 0
    for (let left = count; left > 0; left -= 5) {
      const some = await Promise.allSettled(Array.from({ length: Math.min(left, 5) }, one))
      got += some.filter((r) => r.status === 'fulfilled').length
    }
    return got
  }
}
