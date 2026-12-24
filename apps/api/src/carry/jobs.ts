/**
 * Carries an approved action to Stellar and follows it to the end. Every step is written down before it's taken, so
 * a crash at any point only means carrying on from the last line. The same bytes are sent again, never a new payment.
 */

import { type FeeBumpTransaction, TransactionBuilder } from '@stellar/stellar-sdk'
import {
  balancesAfter,
  carry,
  payFor,
  Refused,
  refusal,
  type Stellar,
  whyRefused,
} from '@stillmine/core/chain'
import type { Event, Job } from '@stillmine/core/flow'
import { log } from '../log.ts'
import type { Settings } from '../settings.ts'
import { jobs, type Row } from '../store.ts'
import { known, NotAllowed } from './allowed.ts'
import type { Blocks } from './blocks.ts'
import type { Ours } from './ours.ts'
import type { Pool } from './pool.ts'

/** Seconds our own transaction lives. Then it's certain it can't land, and the same approval gets a new one. */
const LIFE = 45
const MINUTE = 60_000
/** What still goes out on a day that got too dear: letting a device in, or cutting one off. */
const SAFETY = ['save', 'keep-only', 'add-key']
const DAY = 1_440 * MINUTE
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

export const reportOf = (r: Row): Event => {
  switch (r.state) {
    case 'taken':
      return { type: 'taken' }
    case 'sent':
      return { type: 'sent', hash: r.hash as string }
    case 'already':
      return { type: 'already' }
    case 'refused':
      return { type: 'refused', reason: r.reason ?? { code: 'other' }, public: r.public }
    case 'happened':
      return { type: 'happened', block: r.block as number, hash: r.hash, balances: r.balances }
  }
}

export class Jobs {
  private readonly stellar: Stellar
  private readonly settings: Settings
  private readonly pool: Pool
  private readonly blocks: Blocks
  private readonly ours: Ours
  private readonly guardOf: (guard: string) => Promise<{ owner?: string } | undefined>
  private readonly tell: (r: Row) => void

  constructor(p: {
    stellar: Stellar
    settings: Settings
    pool: Pool
    blocks: Blocks
    ours: Ours
    guardOf: (guard: string) => Promise<{ owner?: string } | undefined>
    tell: (r: Row) => void
  }) {
    this.stellar = p.stellar
    this.settings = p.settings
    this.pool = p.pool
    this.blocks = p.blocks
    this.ours = p.ours
    this.guardOf = p.guardOf
    this.tell = p.tell
  }

  /** Takes an action on. Asked twice, it answers twice and carries once. */
  async take(job: Job): Promise<Event> {
    const { network } = this.settings
    const before = jobs.get(network, job.id)
    const sameTry = before?.approvals.join() === job.approvals.join()
    if (before && (before.state !== 'refused' || sameTry)) return reportOf(before)

    let k: Awaited<ReturnType<typeof known>>
    try {
      k = await known(job, this.stellar.network, await this.blocks.now(), this.guardOf)
    } catch (e) {
      if (!(e instanceof NotAllowed)) throw e
      return { type: 'refused', public: false, reason: { code: 'not-allowed', detail: e.message } }
    }
    // The same request can arrive twice at once, and reading took a moment.
    const meanwhile = jobs.get(network, job.id)
    if (meanwhile && (meanwhile.state !== 'refused' || meanwhile.approvals.join() === job.approvals.join()))
      return reportOf(meanwhile)
    const now = Date.now()
    const { minute, day } = this.settings.acts
    if (
      jobs.since(network, k.guard, now - MINUTE) >= minute ||
      jobs.since(network, k.guard, now - DAY) >= day ||
      (this.ours.tight && !SAFETY.includes(k.kind))
    )
      return { type: 'refused', public: false, reason: { code: 'limit' } }

    const row: Row = {
      network,
      id: job.id,
      guard: k.guard,
      owner: k.owner,
      kind: k.kind,
      call: job.call,
      approvals: job.approvals,
      until: k.until,
      state: 'taken',
      public: before?.public ?? false,
      made: before?.made ?? now,
    }
    jobs.save(row)
    void this.run(row)
    return { type: 'taken' }
  }

  /** After a restart. Accounts still carrying something stay out of the pool until it's settled. */
  resume(rows: Row[]) {
    for (const r of rows) void this.run(r)
  }

  private save(r: Row) {
    jobs.save(r)
    this.tell(r)
  }

  private async run(row: Row) {
    try {
      let r = row
      // Something was on its way when we stopped. Those exact bytes come first.
      if (r.state === 'sent') {
        const next = await this.follow(r)
        if (!next) return
        r = next
      }
      while (r.state === 'taken' || r.state === 'sent') {
        const sent = await this.send(r)
        if (!sent) return
        const next = await this.follow(sent)
        if (!next) return
        r = next
      }
    } catch (e) {
      log('job-stopped', { network: row.network, id: row.id, why: String(e) })
    }
  }

  /** The last check, then the bytes on disk, then Stellar. Nothing comes back when it was refused. */
  private async send(r: Row): Promise<Row | undefined> {
    const k = await known(
      {
        id: r.id,
        network: r.network,
        call: r.call,
        approvals: r.approvals,
        proof: { by: 'approval', who: '', nonce: '', until: r.until },
      },
      this.stellar.network,
      0,
      async () => ({ owner: r.owner }),
    )
    const c = await this.pool.take()
    for (;;) {
      try {
        const inner = await carry(this.stellar, c.key, c.next, k.tree, k.approvals, LIFE)
        const outer = payFor(this.stellar, this.pool.main, inner)
        if (BigInt(outer.fee) > this.settings.most + this.settings.each * BigInt(k.gives)) {
          this.refuse(r, {
            type: 'refused',
            public: r.public,
            reason: { code: 'not-allowed', detail: 'Costs too much' },
          })
          void this.pool.give(c.n, c.next)
          return undefined
        }
        const sent: Row = {
          ...r,
          state: 'sent',
          carrier: c.n,
          envelope: outer.toXdr(),
          hash: Array.from(outer.hash(), (b) => b.toString(16).padStart(2, '0')).join(''),
          dies: Number(inner.timeBounds?.maxTime),
        }
        jobs.save(sent)
        await this.pass(outer)
        this.tell(sent)
        return sent
      } catch (e) {
        if (e instanceof Refused) {
          this.refuse(r, refusal(whyRefused(e, r.guard, k.coins), r.public))
          void this.pool.give(c.n, c.next)
          return undefined
        }
        // Stellar gave no answer. Keep trying for as long as the approval lives.
        if (Date.now() - r.made > 3 * MINUTE) {
          this.refuse(r, { type: 'refused', public: r.public, reason: { code: 'busy' } })
          void this.pool.give(c.n)
          return undefined
        }
        await wait(1_000)
      }
    }
  }

  private refuse(r: Row, e: Event) {
    if (e.type === 'already') this.save({ ...r, state: 'already' })
    else if (e.type === 'refused') this.save({ ...r, state: 'refused', reason: e.reason, public: e.public })
  }

  /** Stellar may be too busy to take it at once. The same bytes can go in again as often as needed. */
  private async pass(t: FeeBumpTransaction) {
    for (let i = 0; i < 5; i++) {
      const a = await this.stellar.ask((s) => s.sendTransaction(t)).catch(() => undefined)
      if (a?.status === 'PENDING' || a?.status === 'DUPLICATE') return
      if (a?.status === 'ERROR') {
        log('not-accepted', { hash: a.hash, why: JSON.stringify(a.errorResult?.toJson() ?? '') })
        return
      }
      await wait(700)
    }
  }

  /** Waits for Stellar's decision. Comes back with a row only if the same approval should get a new transaction. */
  private async follow(r: Row): Promise<Row | undefined> {
    const again = setInterval(() => {
      if (r.envelope)
        void this.pass(
          TransactionBuilder.fromXdr(r.envelope, this.stellar.network.passphrase) as FeeBumpTransaction,
        )
    }, 10_000)
    const outcome = await this.blocks.settled(r.hash as string, r.dies as number)
    clearInterval(again)
    const n = r.carrier as number
    if (outcome === 'dead') {
      void this.pool.give(n)
      return { ...r, state: 'taken' }
    }
    void this.pool.give(n)
    if (outcome.status === 'FAILED') {
      // The approval wasn't used up, and is now public. The last check says whether it could still work.
      const seen = { ...r, state: 'taken' as const, public: true }
      jobs.save(seen)
      return seen
    }
    this.save({
      ...r,
      state: 'happened',
      block: outcome.ledger,
      balances: balancesAfter(outcome.resultMetaXdr, r.owner),
      fee: Number(outcome.resultXdr.feeCharged),
    })
    this.ours.paid(outcome.resultXdr.feeCharged)
    log('done', {
      network: r.network,
      kind: r.kind,
      ms: Date.now() - r.made,
      xlm: Number(outcome.resultXdr.feeCharged) / 1e7,
    })
    return undefined
  }
}
