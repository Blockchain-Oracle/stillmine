/**
 * Dollars coming from another network. They leave there with the person's address written into them, and somebody has
 * to hand them over on Stellar. That's us: from the moment a page says it's about to ask the other wallet, we look for
 * it there, wait for Circle's word, and bring it to its end. Nobody has to keep a page open, and nobody can change
 * whose it is: that's in Circle's words, which we only carry.
 */
import { bringTree, dollarsIn, isOther, passed, again as renew } from '@stillmine/core/across'
import type { Announced, Coming } from '@stillmine/core/across/coming'
import { became, type Left, leftBetween, REACH, tip } from '@stillmine/core/across/other'
import { isAddress, isContract } from '@stillmine/core/address'
import { canTake, carry, dryRun, Refused } from '@stillmine/core/chain'
import { OTHERS, USDC } from '@stillmine/core/config'
import { ACROSS } from '@stillmine/core/config/others'
import type { Reason } from '@stillmine/core/flow'
import type { Ours } from './carry/ours.ts'
import { live } from './live.ts'
import { log } from './log.ts'
import type { Settings } from './settings.ts'
import { perVisitor, type Transfer, transfers } from './store.ts'
import type { Wallets } from './wallets.ts'

const SECOND = 1_000
const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
/** A server of theirs can know a block a moment before another one does. */
const OVERLAP = 20
/** Transfers one visitor can start in a day, and everyone together. */
const STARTS = { each: 20, all: 20_000 }
/** Looks a second: at each network for what hasn't been seen leaving, and at Circle, which hears no more than 40. */
const LOOKS = { asked: 8, left: 25 }
/** More dollars than there are, in Circle's units. */
const TOO_MANY = 10n ** 17n

/** How soon to look again: often while somebody is likely to be watching, and less and less after that. */
const pace = (age: number, ...steps: [until: number, every: number][]) =>
  steps.find(([until]) => age < until)?.[1] ?? HOUR

export class Across {
  private readonly ours: Ours
  private readonly wallets: Wallets
  private readonly settings: Settings
  private readonly busy = new Set<string>()
  constructor(p: { ours: Ours; wallets: Wallets; settings: Settings }) {
    this.ours = p.ours
    this.wallets = p.wallets
    this.settings = p.settings
  }

  /** Written down before the other wallet opens. Saying it twice changes nothing. */
  async note(
    p: Partial<Announced>,
    visitor: string[],
  ): Promise<{ ok: true } | { ok: false; reason: Reason }> {
    const { network } = this.settings
    const { id = '', owner = '', guard = '', from, by = '', units = '', hash } = p
    const refuse = (code: Reason['code']) => ({ ok: false, reason: { code } }) as const
    const right =
      /^[0-9a-f]{32}$/.test(id) && isAddress(owner) && isContract(guard) && isOther(by) && isHash(hash)
    if (!right || !from || !(from in OTHERS) || !/^\d{1,18}$/.test(units)) return refuse('not-allowed')
    if (BigInt(units) < ACROSS.least || BigInt(units) > TOO_MANY) return refuse('not-allowed')
    const had = transfers.get(network, id)
    if (had) {
      if (had.owner !== owner || had.from !== from || had.by.toLowerCase() !== by.toLowerCase())
        return refuse('not-allowed')
      // Asked once more, after a no or days later: it's looked for again from now on, with what they say this time.
      return this.anew(had, { units, quick: !!p.quick, ...(hash && { hash }) })
    }
    if ((await this.wallets.guardOf(guard))?.owner !== owner) return refuse('not-allowed')
    if (!perVisitor.may(network, 'across', visitor, STARTS)) return refuse('limit')
    // From here on it's looked for. Without knowing where, it couldn't be, and the page hears that before it asks.
    const block = await tip(network, from).catch(() => undefined)
    if (block === undefined) return refuse('busy')
    perVisitor.add(network, 'across', visitor)
    const now = Date.now()
    transfers.save({
      ...{ network, id, owner, guard, from, by, units, quick: !!p.quick, hash },
      ...{ state: 'asked', block: block - OVERLAP, made: now, next: now + (hash ? 0 : 3 * SECOND) },
    })
    return { ok: true }
  }

  /** The page heard from the other wallet that it's sent. */
  left(id: string, hash: string): { ok: true } | { ok: false; reason: Reason } {
    const t = transfers.get(this.settings.network, id)
    if (!t || !isHash(hash)) return { ok: false, reason: { code: 'not-allowed' } }
    return this.anew(t, { hash })
  }
  private anew(t: Transfer, more: Partial<Transfer>) {
    const now = Date.now()
    if (t.state === 'asked' || t.state === 'gone')
      transfers.save({ ...t, ...more, state: 'asked', made: now, next: now + (more.hash ? 0 : 3 * SECOND) })
    return { ok: true } as const
  }
  at(id: string): Coming | undefined {
    const t = transfers.get(this.settings.network, id)
    return t && told(t)
  }
  /** What's coming to somebody, and what just came. Only what was really seen leaving: anyone can say the rest. */
  to(owner: string): Coming[] {
    return transfers.of(this.settings.network, owner, Date.now() - HOUR).map(told)
  }

  start() {
    setInterval(() => {
      const looks = new Map<string, number>()
      for (const t of transfers.due(this.settings.network)) {
        if (this.busy.has(t.id)) continue
        // What there's no room for now comes first the next time.
        const at = t.state === 'left' ? 'left' : t.from
        const had = looks.get(at) ?? 0
        if (had >= LOOKS[t.state === 'left' ? 'left' : 'asked']) continue
        looks.set(at, had + 1)
        this.busy.add(t.id)
        void this.step(t)
          .catch((e) => {
            log('across-later', { id: t.id, why: String(e?.message ?? e).slice(0, 200) })
            this.later(t, 15 * SECOND)
          })
          .finally(() => this.busy.delete(t.id))
      }
    }, SECOND).unref()
  }

  private save(t: Transfer) {
    transfers.save(t)
    if (t.state === 'asked') return
    live.tell({ type: 'across', network: t.network, owner: t.owner, coming: told(t) })
  }
  private later(t: Transfer, ms: number) {
    // Something the page told us in the meantime isn't written over.
    transfers.later(t, Date.now() + ms)
  }

  private step(t: Transfer) {
    return t.state === 'asked' ? this.find(t) : this.bring(t)
  }

  /** Looks for it where it leaves. By its record if the page knew it, and by whose it is in any case. */
  private async find(t: Transfer) {
    const age = Date.now() - t.made
    const seen = t.hash ? await became(t.network, t.from, t.hash) : undefined
    if (seen?.failed) return this.save({ ...t, state: 'gone' })
    const { one, all } = seen?.left.some((l) => isFor(t, l))
      ? { one: seen.left.find((l) => isFor(t, l)), all: true }
      : await this.search(t)
    if (one) {
      // What's really in it counts, not what anyone said it would be.
      const { hash, by, units, quick } = one
      const now = Date.now()
      return this.save({ ...t, hash, by, quick, units: String(units), state: 'left', left: now, next: now })
    }
    if (!all) return this.later(t, SECOND)
    // Somebody can leave their wallet's question open for hours, and still say yes to it. And one that their wallet did
    // send can wait there for as long as its fee is too low.
    if (age > (t.hash ? 30 : 2) * DAY) return this.save({ ...t, state: 'gone' })
    this.later(
      t,
      pace(age, [3 * MINUTE, t.hash ? 1_500 : 3 * SECOND], [30 * MINUTE, 15 * SECOND], [2 * DAY, 2 * MINUTE]),
    )
  }
  /** `all`: it has looked at everything there is so far. */
  private async search(t: Transfer): Promise<{ one?: Left; all: boolean }> {
    const newest = await tip(t.network, t.from)
    const to = Math.min(newest, t.block + REACH)
    if (to < t.block) return { all: true }
    const all = await leftBetween(t.network, t.from, t.by, [t.block, to])
    const known = new Set(transfers.hashes(t.network, t.owner, t.from))
    const one = all.find((l) => isFor(t, l) && !known.has(l.hash))
    if (!one) transfers.searched(t, to === newest ? Math.max(t.block, to - OVERLAP) : to + 1)
    return { one, all: to === newest }
  }

  /** It has left. Circle vouches for it, and then it's handed over. */
  private async bring(t: Transfer) {
    const { stellar } = this.ours
    const age = Date.now() - (t.left ?? t.made)
    const all = (await passed(t.network, t.from, t.hash ?? '')) ?? []
    const ours = all.find((m) => m.message && dollarsIn(t.network, m.message)?.to === t.owner)
    if (ours?.there?.sure) return this.over(t, ours.there.hash)
    // Their network can take back a block it had shown. Then it's looked for again.
    if (!all.length && age > 30 * MINUTE && t.hash && !(await became(t.network, t.from, t.hash)))
      return this.save({ ...t, state: 'asked', made: Date.now(), next: Date.now() + MINUTE })
    if (!ours?.message || !ours.attestation) {
      if (t.quick && all.some((m) => m.delayed)) this.save({ ...t, quick: false })
      const every = t.quick ? 1_200 : 5 * SECOND
      return this.later(t, pace(age, [MINUTE, every], [30 * MINUTE, 10 * SECOND], [DAY, 5 * MINUTE]))
    }
    if (!(await canTake(stellar, USDC[t.network], t.owner))) {
      if (!t.waits) this.save({ ...t, waits: 'coin' })
      return this.later(t, pace(age, [10 * MINUTE, 5 * SECOND], [HOUR, 30 * SECOND], [30 * DAY, 10 * MINUTE]))
    }
    if (t.waits) this.save({ ...t, waits: undefined })
    // Two pages can have said the same thing.
    const name = `${t.from} ${t.hash}`
    if (this.busy.has(name)) return this.later(t, 2 * SECOND)
    if (!this.ours.may('bring', t.guard)) {
      log('across-limit', { id: t.id })
      return this.later(t, 10 * MINUTE)
    }
    this.busy.add(name)
    this.ours.hold(name, 'bring', t.guard)
    try {
      const tree = bringTree(t.network, ours.message, ours.attestation)
      // Whether it would work is asked first: one that fails on Stellar costs us all the same.
      await dryRun(stellar, this.ours.pool.main.publicKey(), tree)
      const hash = await this.ours.carry('bring', (c) => carry(stellar, c.key, c.next, tree), t.guard)
      if (hash) return this.over(t, hash)
      this.later(t, pace(age, [10 * MINUTE, 5 * SECOND], [DAY, 5 * MINUTE]))
    } catch (e) {
      if (!(e instanceof Refused)) throw e
      // Somebody else brought it, and Circle hasn't seen that yet. Or its word is over a day old, and we ask for a new
      // one: that never does any harm.
      log('across-refused', { id: t.id, why: e.message })
      const renewed = ours.nonce && (await renew(t.network, ours.nonce).catch(() => false))
      if (!renewed) log('across-not-renewed', { id: t.id })
      this.later(t, pace(age, [10 * MINUTE, 5 * SECOND], [DAY, 5 * MINUTE]))
    } finally {
      this.ours.free(name)
      this.busy.delete(name)
    }
  }
  private over(t: Transfer, here: string) {
    this.save({ ...t, state: 'here', here, waits: undefined })
    log('across-here', { from: t.from, seconds: Math.round((Date.now() - (t.left ?? t.made)) / 1_000) })
  }
}

/**
 * Meant for them, and worth carrying. Anyone can send a speck to anyone, and each one we hand over is paid for out of
 * what we spend on that person in a day.
 */
const isFor = (t: Transfer, l: Left) => l.to === t.owner && l.units >= ACROSS.least
const isHash = (h?: string) => h === undefined || /^0x[0-9a-f]{64}$/.test(h)
const told = ({ id, from, by, units, quick, state, made, left, hash, here, waits }: Transfer): Coming => ({
  ...{ id, from, by, units, quick, state, made },
  ...(left && { left }),
  ...(hash && { hash }),
  ...(here && { here }),
  ...(waits && { waits }),
})
