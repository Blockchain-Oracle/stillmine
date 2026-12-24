/** Our own transactions: opening a wallet, test money, topping up. Each goes out on a free account. */

import {
  Account,
  type FeeBumpTransaction,
  Operation,
  type Transaction,
  TransactionBuilder,
  type xdr,
} from '@stellar/stellar-sdk'
import { payFor, type Stellar } from '@stillmine/core/chain'
import { log } from '../log.ts'
import type { Settings } from '../settings.ts'
import { spent } from '../store.ts'
import type { Blocks } from './blocks.ts'
import type { Carrier, Pool } from './pool.ts'

const LIFE = 45
const TRIES = 3
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

export class Ours {
  readonly stellar: Stellar
  readonly pool: Pool
  readonly blocks: Blocks
  private readonly settings: Settings
  constructor(stellar: Stellar, pool: Pool, blocks: Blocks, settings: Settings) {
    this.settings = settings
    this.stellar = stellar
    this.pool = pool
    this.blocks = blocks
  }

  /** Sends and follows. Says why it didn't work, and nothing once it's in a block and did. */
  async land(t: Transaction | FeeBumpTransaction): Promise<string | undefined> {
    const hash = Array.from(t.hash(), (b) => b.toString(16).padStart(2, '0')).join('')
    const inner = 'innerTransaction' in t ? t.innerTransaction : t
    for (let i = 0; ; i++) {
      const a = await this.stellar.ask((s) => s.sendTransaction(t)).catch(() => undefined)
      if (a?.status === 'PENDING' || a?.status === 'DUPLICATE') break
      if (a?.status === 'ERROR' || i > 8) {
        const why = JSON.stringify(a?.errorResult?.toJson() ?? 'no answer')
        log('not-accepted', { hash, why })
        return why
      }
      await wait(700)
    }
    const dies = Number(inner.timeBounds?.maxTime) || Math.floor(Date.now() / 1000) + LIFE
    const outcome = await this.blocks.settled(hash, dies)
    if (outcome === 'dead') return 'Its time ran out'
    this.paid(outcome.resultXdr.feeCharged)
    return outcome.status === 'SUCCESS' ? undefined : JSON.stringify(outcome.resultXdr.toJson())
  }

  /** Counts what we paid, and says so once when a day gets dear. Someone may be at it. */
  paid(units: bigint) {
    const { network, spends } = this.settings
    const most = (spends * 8n) / 10n
    const before = spent.today(network)
    spent.add(network, units)
    if (before < most && before + units >= most) log('spending-a-lot', { network, xlm: Number(before) / 1e7 })
  }

  /** There's nothing left for today but what keeps a wallet safe. */
  get tight() {
    return spent.today(this.settings.network) >= this.settings.spends
  }

  /** Builds it on a free account, as many times as needed. The main account pays. */
  async carry(build: (c: Carrier) => Promise<Transaction>): Promise<boolean> {
    for (let i = 0; i < TRIES; i++) {
      const c = await this.pool.take()
      try {
        const inner = await build(c)
        if (!(await this.land(payFor(this.stellar, this.pool.main, inner)))) return true
      } catch (e) {
        log('ours-stopped', { why: String(e) })
      } finally {
        void this.pool.give(c.n)
      }
    }
    return false
  }

  /** Classic operations by our main account, such as opening an address or paying one. */
  fromMain = (...operations: xdr.Operation[]) =>
    this.carry(async (c) => {
      const t = new TransactionBuilder(new Account(c.key.publicKey(), (c.next - 1n).toString()), {
        fee: '10000',
        networkPassphrase: this.stellar.network.passphrase,
      }).setTimeout(LIFE)
      for (const o of operations) t.addOperation(o)
      const built = t.build()
      built.sign(c.key, this.pool.main)
      return built
    })

  /** Moves our own XLM. Always names who pays, because the account that carries it isn't the one that has it. */
  open = (to: string, units: bigint) =>
    this.fromMain(
      Operation.createAccount({
        source: this.pool.main.publicKey(),
        destination: to,
        startingBalance: (Number(units) / 1e7).toFixed(7),
      }),
    )
}
