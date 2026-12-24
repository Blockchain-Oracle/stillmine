/** Test XLM for anyone who asks. Ours comes from Stellar's own giver, collected ahead, so nobody waits for it. */

import { Asset, Keypair, Operation, TransactionBuilder } from '@stellar/stellar-sdk'
import { isAddress } from '@stillmine/core/address'
import { send } from '@stillmine/core/chain'
import { ROB_ME } from '@stillmine/core/config'
import type { Reason } from '@stillmine/core/flow'
import type { Ours } from './carry/ours.ts'
import { log } from './log.ts'

const GIVES = '10000'
const UNIT = 10_000_000n
/** Collect more when there's less than this. */
const LOW = 60_000n * UNIT
const HIGH = 100_000n * UNIT
const EACH = 10_000n * UNIT
const DAY = 86_400_000

export class TestMoney {
  private readonly ours: Ours
  private given = new Map<string, number>()
  private collecting?: Promise<void>
  constructor(ours: Ours) {
    this.ours = ours
  }

  async give(to: string): Promise<{ ok: true } | { ok: false; reason: Reason }> {
    if (!isAddress(to)) return { ok: false, reason: { code: 'not-allowed' } }
    if (Date.now() - (this.given.get(to) ?? 0) < DAY) return { ok: false, reason: { code: 'limit' } }
    this.given.set(to, Date.now())
    const done = await this.ours.fromMain(
      Operation.payment({
        source: this.ours.pool.main.publicKey(),
        destination: to,
        asset: Asset.native(),
        amount: GIVES,
      }),
    )
    if (!done) this.given.delete(to)
    void this.stock().catch(() => undefined)
    return done ? { ok: true } : { ok: false, reason: { code: 'busy' } }
  }

  /** The published wallet always has something in it, or there'd be nothing to try to take. */
  async keepRobMe() {
    const held = await this.ours.stellar
      .ask((s) => s.getAccountEntry(ROB_ME.owner))
      .then(
        (a) => a.balance,
        () => undefined,
      )
    if (held !== undefined && held < EACH / 2n) await this.give(ROB_ME.owner)
  }

  /** Opens our own account if it's new, and keeps it full. */
  async stock() {
    const { stellar, pool } = this.ours
    const main = pool.main.publicKey()
    const held = await stellar
      .ask((s) => s.getAccountEntry(main))
      .then(
        (a) => a.balance,
        () => 0n,
      )
    if (held === 0n) await this.ask(main)
    if (held >= LOW || this.collecting) return
    this.collecting = this.collect(Number((HIGH - held) / EACH)).finally(() => {
      this.collecting = undefined
    })
    // The first time there's nothing to give yet. Later it fills up behind people's backs.
    void this.collecting.catch((e) => log('no-test-money', { why: String(e) }))
  }

  /** Each new address gets 10,000 from Stellar's giver, then hands it all to ours. */
  private async collect(count: number) {
    const { stellar, pool } = this.ours
    const one = async () => {
      const k = Keypair.random()
      await this.ask(k.publicKey())
      const account = await stellar.ask((s) => s.getAccount(k.publicKey()))
      const t = new TransactionBuilder(account, {
        fee: '1000',
        networkPassphrase: stellar.network.passphrase,
      })
        .addOperation(Operation.accountMerge({ destination: pool.main.publicKey() }))
        .setTimeout(60)
        .build()
      t.sign(k)
      await send(stellar, t)
    }
    const results = await Promise.allSettled(Array.from({ length: Math.min(count, 10) }, one))
    log('test-money', { collected: results.filter((r) => r.status === 'fulfilled').length })
  }

  private async ask(address: string) {
    const r = await fetch(`${this.ours.stellar.network.friendbot}?addr=${address}`, {
      signal: AbortSignal.timeout(20_000),
    })
    if (!r.ok) throw new Error(`Stellar’s giver said ${r.status}`)
  }
}
