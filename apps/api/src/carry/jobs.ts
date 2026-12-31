/**
 * Carries an approved action to Stellar and follows it to the end. Every step is written down before it's taken, so
 * a crash at any point only means carrying on from the last line. The same bytes are sent again, never a new payment.
 */

import { type FeeBumpTransaction, TransactionBuilder } from '@stellar/stellar-sdk'
import {
  balancesAfter,
  canTake,
  carry,
  type Does,
  helperNow,
  isEmpty,
  lastFinish,
  nextPaper,
  numbersIn,
  payFor,
  Refused,
  refusal,
  type Stellar,
  signedPaper,
  whyRefused,
  whyStuck,
} from '@stillmine/core/chain'
import { POCKETS, TIME } from '@stillmine/core/config'
import { type Event, type Job, TODAY, TOO_DEAR, type Way } from '@stillmine/core/flow'
import { story } from '@stillmine/core/read/helpers'
import { wayNow } from '@stillmine/core/send/onward'
import { pocketOf } from '@stillmine/core/trade'
import { log } from '../log.ts'
import type { Settings } from '../settings.ts'
import { type Halfway, jobs, links, type Row, wallets } from '../store.ts'
import { type Guards, known, NotAllowed } from './allowed.ts'
import type { Blocks } from './blocks.ts'
import { type Ours, offering } from './ours.ts'
import type { Pool } from './pool.ts'

/** Seconds our own transaction lives. Then it's certain it can't land, and the same approval gets a new one. */
const LIFE = 45
const MINUTE = 60_000
/** What keeps a wallet safe: letting a device in, or cutting one off. It has its own money. */
const SAFETY = ['save', 'keep-only', 'add-key']
const DAY = 1_440 * MINUTE
/** Times one approval may land and not work. Each costs us, and one that changes its mind in the block costs forever. */
const MOST_FAILED = 3
/** An empty one-time address whose story can't be found after this many looks isn't one we can follow. */
const LOOKS = 20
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
    case 'halfway':
      if (r.onward?.stuck)
        return { type: 'stuck', reason: r.onward.stuck, ...(r.onward.byHand && { byHand: true }) }
      return { type: 'happened', block: r.block as number, hash: r.hash, balances: r.balances }
    case 'ended':
      return {
        type: 'ended',
        way: r.onward?.end?.way ?? 'finish',
        block: r.onward?.end?.block,
        hash: r.onward?.end?.hash,
        balances: r.balances,
      }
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
  private readonly guards: Guards
  private readonly tell: (r: Row) => void

  constructor(p: {
    stellar: Stellar
    settings: Settings
    pool: Pool
    blocks: Blocks
    ours: Ours
    guards: Guards
    tell: (r: Row) => void
  }) {
    this.stellar = p.stellar
    this.settings = p.settings
    this.pool = p.pool
    this.blocks = p.blocks
    this.ours = p.ours
    this.guards = p.guards
    this.tell = p.tell
  }

  /** Takes an action on. Asked twice, it answers twice and carries once. */
  async take(job: Job): Promise<Event> {
    const { network } = this.settings
    const before = jobs.get(network, job.id)
    // An approval counts by its own number. Written another way it's still the same one, and anyone can write it.
    const tryOf = (approvals: string[]) =>
      [...numbersIn(approvals, this.stellar.network.passphrase)].sort().join()
    const sameTry = !!before && tryOf(before.approvals) === tryOf(job.approvals)
    if (before && (before.state !== 'refused' || sameTry)) return reportOf(before)
    /** An earlier try of the same number was in Stellar's hands, and can still be used until it ends. */
    const seen = before?.public ?? false

    let k: Awaited<ReturnType<typeof known>>
    try {
      k = await known(job, this.stellar.network, await this.blocks.now(), this.guards)
    } catch (e) {
      if (!(e instanceof NotAllowed)) throw e
      return { type: 'refused', public: seen, reason: { code: e.code, detail: e.message } }
    }
    // The same request can arrive twice at once, and reading took a moment.
    const meanwhile = jobs.get(network, job.id)
    // Whoever watches an address hears its numbers. A refused one is still that wallet's, and nobody else's payment.
    if (meanwhile && meanwhile.guard !== k.guard)
      return { type: 'refused', public: false, reason: { code: 'not-allowed', detail: 'Not its number' } }
    if (meanwhile && (meanwhile.state !== 'refused' || tryOf(meanwhile.approvals) === tryOf(job.approvals)))
      return reportOf(meanwhile)
    const now = Date.now()
    const { minute, day } = this.settings.acts
    if (jobs.since(network, k.guard, now - MINUTE) >= minute)
      return { type: 'refused', public: seen, reason: { code: 'limit' } }
    if (
      jobs.since(network, k.guard, now - DAY) >= day ||
      !this.ours.may(this.ours.kindOf(SAFETY.includes(k.kind), k.guard), k.guard, { gives: k.gives })
    )
      return { type: 'refused', public: seen, reason: { code: 'limit', detail: TODAY } }
    if (k.gives) wallets.brings(network, k.guard, k.gives)
    jobs.tried(network, k.guard)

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
      public: seen,
      made: before?.made ?? now,
      ...(before?.fails && { fails: before.fails }),
      ...(job.onward && { onward: { ...job.onward, since: now } }),
      ...(job.link && { link: job.link }),
    }
    // Before the money moves: whatever happens to us then, this is what brings it home.
    if (job.link) links.save({ network, id: job.id, guard: k.guard, owner: k.owner, link: job.link })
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
    this.ours.hold(row.id, this.ours.kindOf(SAFETY.includes(row.kind), row.guard), row.guard)
    try {
      let r = row
      // Something was on its way when we stopped. Those exact bytes come first.
      if (r.state === 'sent') {
        const next = await this.follow(r)
        if (!next) return
        r = next
      }
      // The exchange may have closed its address, or stopped taking the coin. Better known before the money leaves.
      const { onward: o } = r
      if (r.state === 'taken' && o && !(await canTake(this.stellar, o.coin, o.to).catch(() => true)))
        return this.refuse(r, { type: 'refused', public: r.public, reason: { code: 'not-accepted' } })
      while (r.state === 'taken' || r.state === 'sent') {
        const sent = await this.send(r)
        if (!sent) return
        if (sent.state === 'halfway') {
          r = sent
          break
        }
        const next = await this.follow(sent)
        if (!next) return
        r = next
      }
      if (r.state === 'halfway') await this.goOn(r)
    } catch (e) {
      log('job-stopped', { network: row.network, id: row.id, why: String(e) })
    } finally {
      this.ours.free(row.id)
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
        ...(r.onward && { onward: r.onward }),
        ...(r.link && { link: r.link }),
        proof: { by: 'approval', who: '', nonce: '', until: r.until },
      },
      this.stellar.network,
      0,
      // It was all checked when we took it on. A key taken out since then is Stellar's to refuse, and it will.
      {
        of: async () => ({ owner: r.owner }),
        holds: async () => true,
        open: async () => true,
        // Looked at again: a contract can appear at an address that had none a moment ago.
        coin: this.guards.coin,
      },
    ).catch((e) => {
      if (e instanceof NotAllowed) return e
      throw e
    })
    if (k instanceof NotAllowed) {
      this.refuse(r, { type: 'refused', public: r.public, reason: { code: k.code, detail: k.message } })
      return undefined
    }
    if ((r.fails ?? 0) >= MOST_FAILED) {
      this.refuse(r, { type: 'refused', public: true, reason: { code: 'other', detail: 'It keeps failing' } })
      return undefined
    }
    const c = await this.pool.take(this.ours.comesFirst(r.guard))
    for (;;) {
      try {
        const inner = await carry(this.stellar, c.key, c.next, k.tree, k.approvals, LIFE)
        const outer = payFor(this.stellar, this.pool.main, inner)
        if (BigInt(outer.fee) > this.settings.most + this.settings.each * BigInt(k.gives)) {
          this.refuse(r, {
            type: 'refused',
            public: r.public,
            reason: { code: 'not-allowed', detail: TOO_DEAR },
          })
          void this.pool.give(c.n, c.next)
          return undefined
        }
        // Now we know what it costs. Held at that, and asked once more: many dear ones at once would each have seen an
        // empty day before.
        const what = this.ours.kindOf(SAFETY.includes(r.kind), r.guard)
        const units = this.ours.priceOf(outer)
        this.ours.hold(r.id, what, r.guard, units)
        if (!this.ours.may(what, r.guard, { id: r.id, units, gives: k.gives })) {
          this.refuse(r, { type: 'refused', public: r.public, reason: { code: 'limit', detail: TODAY } })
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
          // From here on others can have it too, whether it lands or not.
          public: true,
        }
        jobs.save(sent)
        await this.pass(outer)
        this.tell(sent)
        return sent
      } catch (e) {
        if (e instanceof Refused) {
          void this.pool.give(c.n, c.next)
          const by =
            r.kind === 'swap' || r.kind === 'bet' || r.kind === 'trade'
              ? 'exchange'
              : r.kind === 'earn'
                ? k.asks
                : (r.onward ?? r.link)
                  ? 'helper'
                  : undefined
          const own =
            r.kind === 'trade' && POCKETS[this.stellar.network.id]
              ? pocketOf(this.stellar.network, k)
              : undefined
          const why = refusal(whyRefused(e, r.guard, k.coins, by, own), r.public)
          if (why.type === 'already' && r.onward) {
            // An earlier try did it. The money may still be at the one-time address, so its papers have to go out.
            const there: Row = { ...r, state: 'halfway', onward: { ...r.onward, since: Date.now() } }
            this.save(there)
            return there
          }
          this.refuse(r, why)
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
    const outcome = await offering(this.blocks.settled(r.hash as string, r.dies as number), () => {
      if (r.envelope)
        void this.pass(
          TransactionBuilder.fromXdr(r.envelope, this.stellar.network.passphrase) as FeeBumpTransaction,
        )
    })
    const n = r.carrier as number
    if (outcome === 'dead') {
      void this.pool.give(n)
      return { ...r, state: 'taken' }
    }
    void this.pool.give(n)
    const what = this.ours.kindOf(SAFETY.includes(r.kind), r.guard)
    this.ours.paid(what, outcome.resultXdr.feeCharged, r.guard)
    if (outcome.status === 'FAILED') {
      // The approval wasn't used up, and is now public. The last check says whether it could still work.
      const seen = { ...r, state: 'taken' as const, public: true, fails: (r.fails ?? 0) + 1 }
      jobs.save(seen)
      return seen
    }
    const landed: Row = {
      ...r,
      state: r.onward ? 'halfway' : 'happened',
      block: outcome.ledger,
      balances: balancesAfter(outcome.resultMetaXdr, r.owner),
      fee: Number(outcome.resultXdr.feeCharged),
      ...(r.onward && { onward: { ...r.onward, since: Date.now() } }),
    }
    this.save(landed)
    // It's written down now. The second half of a payment to an exchange can take a day.
    this.ours.free(r.id)
    log('done', {
      network: r.network,
      kind: r.kind,
      ms: Date.now() - r.made,
      xlm: Number(outcome.resultXdr.feeCharged) / 1e7,
    })
    return r.onward && landed
  }

  private readonly wakers = new Map<string, () => void>()
  /** What someone chose for money their exchange wouldn't take. Only who knows its word may. */
  choose(id: string, word: string, way: Way): boolean {
    const r = jobs.get(this.settings.network, id)
    const { onward: o } = r ?? {}
    if (r?.state !== 'halfway' || !o || o.word !== word) return false
    if (o.byHand || o.way === way) return true
    const { stuck: _, ...rest } = o
    this.save({ ...r, onward: { ...rest, way, since: Date.now() } })
    this.wakers.get(id)?.()
    return true
  }

  /**
   * The second half of a payment to an exchange. The one-time address has its money: its next paper goes out until
   * the address is closed. Each round starts from what Stellar says now, so stopping anywhere costs nothing.
   */
  private async goOn({ id }: Row) {
    const { network } = this.settings
    const rest = (ms: number) =>
      Promise.race([wait(ms), new Promise<void>((wake) => this.wakers.set(id, wake))])
    let looked = 0
    for (let round = 0; ; round++) {
      if (round > 20) await rest(MINUTE)
      const r = jobs.get(network, id)
      const { onward: o } = r ?? {}
      if (r?.state !== 'halfway' || !o) break
      const at = await helperNow(this.stellar, o).catch(() => undefined)
      if (!at || at.block < (r.block ?? 0)) {
        await wait(1_000)
        continue
      }
      if (isEmpty(o, at)) {
        // Not by us, or we stopped before writing it down. The public record knows how it ended.
        const s = await story(this.stellar.network, o.helper, r.owner).catch(() => 'busy' as const)
        if (s && s !== 'busy' && s.end !== 'open')
          this.over(r, o, { way: s.end === 'paid' ? 'finish' : 'back', hash: s.hash })
        // A record that doesn't answer has said nothing. Only one that answers, and doesn't know it, counts.
        else if (s === 'busy') await rest(MINUTE / 6)
        else if (++looked > LOOKS) {
          log('no-story', { network, id })
          break
        } else await wait(3_000)
        round = 0
        continue
      }
      const way = wayNow(o, o, at.block)
      if (!way) {
        const left = (lastFinish(o.from) + 1 - at.block) * TIME.block
        await rest(o.byHand ? 5 * MINUTE : Math.min(Math.max(1_000, left), 5 * MINUTE))
        // Only their passkey can move it now, and their own history shows it to them.
        if (o.byHand && Date.now() - o.since > DAY) break
        if (!o.byHand) round = 0
        continue
      }
      const next = nextPaper(o, at, way)
      if (next === 'wait') {
        await wait(1_000)
        continue
      }
      const why = next ? await this.paper(r, o, way, next) : 'Every paper was used'
      // Asked for something else while this one was on its way.
      const now = jobs.get(network, id)
      if (why && now?.state === 'halfway' && now.onward?.way === o.way) {
        const e = whyStuck(way, why)
        if (e) {
          log('stuck', { network, way, why: why.slice(0, 200) })
          const { way: _, ...undecided } = o
          this.save({
            ...now,
            onward: { ...undecided, stuck: e.reason, since: Date.now(), ...(e.byHand && { byHand: true }) },
          })
        }
      }
    }
    this.wakers.delete(id)
  }

  /** Sends one, and pays for it. Says why if Stellar refused it. */
  private async paper(
    r: Row,
    o: Halfway,
    way: Way,
    { does, n }: { does: Does; n: number },
  ): Promise<string | undefined> {
    const inner = signedPaper(o, r.owner, does, n, this.stellar.network.passphrase)
    const outer = payFor(this.stellar, this.pool.main, inner)
    const hash = Array.from(outer.hash(), (b) => b.toString(16).padStart(2, '0')).join('')
    await this.pass(outer)
    // It never expires by itself, so after a while we look again and send whatever fits then.
    const outcome = await this.blocks.settled(hash, Math.floor(Date.now() / 1000) + LIFE)
    if (outcome === 'dead') return undefined
    this.ours.paid('pay', outcome.resultXdr.feeCharged, r.guard)
    if (outcome.status === 'FAILED') return JSON.stringify(outcome.resultXdr.toJson())
    this.over(r, o, { way, hash, block: outcome.ledger }, balancesAfter(outcome.resultMetaXdr, r.owner))
    return undefined
  }

  private over(r: Row, o: Halfway, end: NonNullable<Halfway['end']>, balances = r.balances) {
    const { stuck: _, ...rest } = o
    this.save({ ...r, state: 'ended', balances, onward: { ...rest, end } })
    log('done', {
      network: r.network,
      kind: end.way === 'back' ? 'brought-back' : 'exchange',
      ms: Date.now() - r.made,
    })
  }
}
