/** Our own transactions: opening a wallet, Testnet money, topping up. Each goes out on a free account. */

import {
  Account,
  Asset,
  type FeeBumpTransaction,
  Memo,
  Operation,
  type Transaction,
  TransactionBuilder,
  type xdr,
} from '@stellar/stellar-sdk'
import { hex, payFor, type Stellar } from '@stillmine/core/chain'
import { DEPOSIT_MEMO } from '@stillmine/core/config'
import { fromUnits } from '@stillmine/core/money'
import { log } from '../log.ts'
import type { Settings } from '../settings.ts'
import { type Cost, spent, wallets } from '../store.ts'
import type { Blocks } from './blocks.ts'
import type { Carrier, Pool } from './pool.ts'

const LIFE = 45
const TRIES = 3
/** What one action costs, a little on the high side. */
const TYPICAL = 500_000n
/** Bringing one coin along, the same way. */
const PER_COIN = 500_000n
/** What `payFor` offers for a place in a block: 0.02 XLM for each of two steps. */
const PLACE = 400_000n

interface Held {
  what: Cost
  guard: string
  units: bigint
}
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
/** Two blocks without it, and it's offered again. */
const AGAIN = 10_000
/**
 * Runs beside a wait for Stellar's decision. On a busy day Stellar can forget one it said yes to, and then nobody would
 * hear of it until its time runs out. The same bytes can go in as often as needed: they only ever count once.
 */
export async function offering<T>(decision: Promise<T>, offer: () => unknown): Promise<T> {
  const again = setInterval(() => void offer(), AGAIN)
  return decision.finally(() => clearInterval(again))
}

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
  async land(t: Transaction | FeeBumpTransaction, what: Cost, guard?: string): Promise<string | undefined> {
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
    const outcome = await offering(this.blocks.settled(hash, dies), () =>
      this.stellar.ask((s) => s.sendTransaction(t)).catch(() => undefined),
    )
    if (outcome === 'dead') return 'Its time ran out'
    this.paid(what, outcome.resultXdr.feeCharged, guard)
    return outcome.status === 'SUCCESS' ? undefined : JSON.stringify(outcome.resultXdr.toJson())
  }

  /** Counts what we paid, for what, and for which wallet. Says so once when a day gets dear: someone may be at it. */
  paid(what: Cost, units: bigint, guard?: string) {
    const { network, gift, opens, pays, safety, brings } = this.settings
    const day = { pay: pays.all, gift: gift * BigInt(opens.all), safety: safety.all, bring: brings.all }
    const most = ((day[what as keyof typeof day] ?? pays.all) * 7n) / 10n
    const before = spent.today(network, what)
    spent.add(network, what, units, guard)
    if (before < most && before + units >= most)
      log('spending-a-lot', { network, on: what, xlm: Number(before + units) / 1e7 })
  }

  /** Whose money it is. Until its address is locked, a wallet lives on what we set aside for making it. */
  kindOf(safety: boolean, guard: string): Cost {
    if (wallets.isNew(this.settings.network, guard)) return 'setup'
    return safety ? 'safety' : 'pay'
  }

  /**
   * Whether this wallet may still cost us something today. The more of the day's money is gone, the less each gets, so
   * a few can't stop everyone. What's under way counts too, or a hundred at once would all still see an empty day.
   * `id`: this action's own, and `units` what it would cost, once we know.
   */
  may(what: Cost, guard: string, { id = '', units = 1n, gives = 0 } = {}): boolean {
    const { network, pays, safety, starts, brings } = this.settings
    const day = what === 'setup' ? starts : what === 'safety' ? safety : what === 'bring' ? brings : pays
    const under = [...this.held].flatMap(([other, h]) => (h.what === what && other !== id ? [h] : []))
    const sum = (some: Held[]) => some.reduce((n, h) => n + h.units, units)
    const all = spent.today(network, what) + sum(under)
    if (all > day.all) return false
    // Somebody who brings many coins costs more, and may have to do it twice. Not once the day is half gone: then the
    // rest is for everyone else who is just starting.
    const coins =
      what === 'setup' && all * 2n <= day.all ? Math.max(gives, wallets.coinsOf(network, guard)) : 0
    const more = 2n * PER_COIN * BigInt(coins)
    const most = (all * 5n > day.all * 4n ? day.last : all * 2n > day.all ? day.late : day.each) + more
    if (spent.by(network, what, guard) + sum(under.filter((h) => h.guard === guard)) > most) return false
    if (what === 'setup' || this.isOurs(guard)) return true
    return spent.byStrangers(network, what) + sum(under.filter((h) => !this.isOurs(h.guard))) <= day.strangers
  }
  private readonly held = new Map<string, Held>()
  /** One we said yes to. It counts from now until it's over: a usual price at first, its own as soon as we know it. */
  hold = (id: string, what: Cost, guard: string, units = TYPICAL) =>
    void this.held.set(id, { what, guard, units })
  free = (id: string) => void this.held.delete(id)
  /** What it's likely to cost, from what we offer for it. Stellar hardly ever takes the part for a place in a block. */
  priceOf = (t: FeeBumpTransaction) => {
    const units = BigInt(t.fee) - PLACE
    return units > 0n ? units : 0n
  }

  isOurs = (guard: string) => wallets.isOurs(this.settings.network, guard)
  /** The accounts kept back are for our own who haven't asked for much today, and for whoever is just starting. */
  comesFirst(guard: string): boolean {
    const { network, pays } = this.settings
    return (
      wallets.isNew(network, guard) || (this.isOurs(guard) && spent.by(network, 'pay', guard) < pays.late)
    )
  }

  /** Builds it on a free account, as many times as needed. The main account pays. Gives its hash once it's done. */
  async carry(
    what: Cost,
    build: (c: Carrier) => Promise<Transaction>,
    guard?: string,
  ): Promise<string | undefined> {
    for (let i = 0; i < TRIES; i++) {
      const c = await this.pool.take()
      try {
        const inner = await build(c)
        const paid = payFor(this.stellar, this.pool.main, inner)
        if (!(await this.land(paid, what, guard))) return hex(paid.hash())
      } catch (e) {
        log('ours-stopped', { why: String(e) })
      } finally {
        void this.pool.give(c.n)
      }
    }
    return undefined
  }

  /** Classic operations by our main account, such as opening an address or paying one. */
  fromMain = (...operations: xdr.Operation[]) => this.fromMainSaying(undefined, ...operations)
  private fromMainSaying = (memo: string | undefined, ...operations: xdr.Operation[]) =>
    this.carry('gift', async (c) => {
      const t = new TransactionBuilder(new Account(c.key.publicKey(), (c.next - 1n).toString()), {
        fee: '10000',
        networkPassphrase: this.stellar.network.passphrase,
        ...(memo && { memo: Memo.text(memo) }),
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
        startingBalance: fromUnits(units),
      }),
    )
  /** What Stellar holds at somebody's address, put down by us. It says so, or it would look like money for them. */
  deposit = (to: string, units: bigint) =>
    this.fromMainSaying(
      DEPOSIT_MEMO,
      Operation.payment({
        source: this.pool.main.publicKey(),
        destination: to,
        asset: Asset.native(),
        amount: fromUnits(units),
      }),
    )
}
