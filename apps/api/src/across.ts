/**
 * Dollars coming from another network. They leave there with the person's address written into them, and somebody has
 * to hand them over on Stellar. That's us: from the moment a page says it's about to ask the other wallet, we look for
 * it there, wait for Circle's word, and bring it to its end. Nobody has to keep a page open, and nobody can change
 * whose it is: that's in Circle's words, which we only carry.
 */
import { bringTree, dollarsIn, isOn, isSame, passed, again as renew } from '@stillmine/core/across'
import { markOf } from '@stillmine/core/across/bring-solana'
import type { Announced, Coming } from '@stillmine/core/across/coming'
import { clock, type LeftThere, leftWith, lookAt, recordOf } from '@stillmine/core/across/from-solana'
import { fromLetters } from '@stillmine/core/across/letters'
import { became, leftBetween, REACH, tip } from '@stillmine/core/across/other'
import { isAddress, isContract } from '@stillmine/core/address'
import { canTake, carry, dryRun, Refused } from '@stillmine/core/chain'
import { type KinId, OTHERS, type OtherId, USDC } from '@stillmine/core/config'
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
/** Times one visitor can ask for one in a day, a second try counted too, and everyone together. */
const STARTS = { each: 30, all: 20_000 }
/**
 * Looks a second: at each network for what hasn't been seen leaving, and at Circle, which hears no more than 40. On
 * Solana one question is enough for all of them.
 */
const LOOKS = { asked: 8, solana: 100, left: 25 }
/** Once somebody was asked on Solana: how long it may still come, and how many blocks. Twice what a paper is good for. */
const LASTS = { ms: 15 * MINUTE, blocks: 300 }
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
    if (!from || !Object.hasOwn(OTHERS, from) || !isOn(from, by) || !isHash(from, hash))
      return refuse('not-allowed')
    const right = /^[0-9a-f]{32}$/.test(id) && isAddress(owner) && isContract(guard)
    if (!right || !/^\d{1,18}$/.test(units)) return refuse('not-allowed')
    if (BigInt(units) < ACROSS.least || BigInt(units) > TOO_MANY) return refuse('not-allowed')
    const had = () => transfers.get(network, id)
    const another = (t = had()) => !!t && (t.owner !== owner || t.from !== from || !isSame(t.by, by))
    if (another()) return refuse('not-allowed')
    if (!had() && (await this.wallets.guardOf(guard))?.owner !== owner) return refuse('not-allowed')
    if (!perVisitor.may(network, 'across', visitor, STARTS)) return refuse('limit')
    // From here on it's looked for. Without knowing where, it couldn't be, and the page hears that before it asks.
    const block = await this.tip(from).catch(() => undefined)
    if (block === undefined) return refuse('busy')
    perVisitor.add(network, 'across', visitor)
    const now = Date.now()
    // Asked once more, after a no or days later: it's looked for again from now on, with what they say this time.
    const again = had()
    if (another(again)) return refuse('not-allowed')
    if (again) return this.anew(again, block, { units, quick: !!p.quick, ...(hash && { hash }) })
    transfers.save({
      ...{ network, id, owner, guard, from, by, units, quick: !!p.quick, hash },
      ...{ state: 'asked', block, made: now, next: now + (hash ? 0 : 3 * SECOND) },
    })
    return { ok: true }
  }

  /** The page heard from the other wallet that it's sent. */
  async left(id: string, hash: string): Promise<{ ok: true } | { ok: false; reason: Reason }> {
    const { network } = this.settings
    const from = transfers.get(network, id)?.from
    if (!from || !isHash(from, hash)) return { ok: false, reason: { code: 'not-allowed' } }
    const block = from === 'solana' ? await this.tip(from).catch(() => undefined) : undefined
    const t = transfers.get(network, id)
    return t ? this.anew(t, block ?? t.block, { hash }) : { ok: false, reason: { code: 'not-allowed' } }
  }
  /**
   * On Solana it counts from here how long it can still come. The others are searched block by block, and the first try
   * may be in one of the older ones.
   */
  private anew(t: Transfer, block: number, more: Partial<Transfer>) {
    const now = Date.now()
    if (t.state === 'asked' || t.state === 'gone')
      transfers.save({
        ...{ ...t, ...more, ...(t.from === 'solana' && { block }) },
        ...{ state: 'asked', made: now, next: now + (more.hash ? 0 : 3 * SECOND) },
      })
    return { ok: true } as const
  }
  /** Where to begin looking on a network. */
  private async tip(from: OtherId) {
    const { network } = this.settings
    return (from === 'solana' ? (await clock(network)).height : await tip(network, from)) - OVERLAP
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
      const there: Transfer[] = []
      for (const t of transfers.due(this.settings.network)) {
        if (this.busy.has(t.id)) continue
        // What there's no room for now comes first the next time.
        const at = t.state === 'left' ? 'left' : t.from
        const had = looks.get(at) ?? 0
        if (had >= LOOKS[at === 'left' || at === 'solana' ? at : 'asked']) continue
        looks.set(at, had + 1)
        if (at === 'solana') there.push(t)
        else this.does([t], () => this.step(t))
      }
      if (there.length) this.does(there, () => this.onSolana(there))
    }, SECOND).unref()
  }
  private does(all: Transfer[], what: () => Promise<unknown>) {
    for (const t of all) this.busy.add(t.id)
    void what()
      .catch((e) => {
        log('across-later', { id: all[0]?.id, all: all.length, why: String(e?.message ?? e).slice(0, 200) })
        for (const t of all) this.later(t, 15 * SECOND)
      })
      .finally(() => {
        for (const t of all) this.busy.delete(t.id)
      })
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
    return t.state === 'left' || t.from === 'solana' ? this.bring(t) : this.find(t, t.from)
  }

  /** Looks for it where it leaves. By its record if the page knew it, and by whose it is in any case. */
  private async find(t: Transfer, from: KinId) {
    const { one, all, failed } = await this.among(t, from)
    if (failed) return this.save({ ...t, state: 'gone' })
    if (one) return this.found(t, one)
    if (!all) return this.later(t, SECOND)
    // Somebody can leave their wallet's question open for hours, and still say yes to it. And one that their wallet did
    // send can wait there for as long as its fee is too low.
    if (Date.now() - t.made > (t.hash ? 30 : 2) * DAY) return this.save({ ...t, state: 'gone' })
    this.notYet(t)
  }
  private found(t: Transfer, one: LeftThere & { hash: string }) {
    // What's really in it counts, not what anyone said it would be.
    const { hash, by, units, quick } = one
    const now = Date.now()
    this.save({ ...t, hash, by, quick, units: String(units), state: 'left', left: now, next: now })
  }
  private notYet(t: Transfer) {
    const often = t.hash ? 1_500 : 3 * SECOND
    const age = Date.now() - t.made
    this.later(t, pace(age, [3 * MINUTE, often], [30 * MINUTE, 15 * SECOND], [2 * DAY, 2 * MINUTE]))
  }

  /**
   * On Solana it's known where Circle's words about it will be, before it leaves. So one question is enough for all of
   * them, and nobody's can hold up anybody else's.
   */
  private async onSolana(all: Transfer[]) {
    const { network } = this.settings
    const old = (t: Transfer) => Date.now() - t.made > LASTS.ms
    // A paper there is only good for so many blocks. Whoever says that it never left has to have come past them.
    const now = all.some(old) ? await clock(network) : undefined
    const { left } = await lookAt(
      network,
      all.map((t) => markOf(t.id)),
      { since: now?.slot },
    )
    await Promise.all(
      all.map(async (t, i) => {
        const one = left[i]
        if (one && isFor(t, one)) {
          // It has left, whether or not that node still knows its record.
          const hash = await recordOf(network, markOf(t.id)).catch(() => undefined)
          return hash ? this.found(t, { ...one, hash }) : this.notYet(t)
        }
        if (now && old(t) && now.height > t.block + LASTS.blocks) return this.save({ ...t, state: 'gone' })
        this.notYet(t)
      }),
    )
  }
  private async among(t: Transfer, from: KinId): Promise<Found> {
    const seen = t.hash ? await became(t.network, from, t.hash) : undefined
    if (seen?.failed) return { all: true, failed: true }
    const one = seen?.left.find((l) => isFor(t, l))
    return one ? { one, all: true } : this.search(t, from)
  }
  private async search(t: Transfer, from: KinId): Promise<Found> {
    const newest = await tip(t.network, from)
    const to = Math.min(newest, t.block + REACH)
    if (to < t.block) return { all: true }
    const all = await leftBetween(t.network, from, t.by, [t.block, to])
    const known = new Set(transfers.hashes(t.network, t.owner, from))
    const one = all.find((l) => isFor(t, l) && !known.has(l.hash))
    if (!one) transfers.searched(t, to === newest ? Math.max(t.block, to - OVERLAP) : to + 1)
    return { one, all: to === newest }
  }

  private async isStill({ network, from, hash, id }: Transfer) {
    if (from === 'solana') return !!(await leftWith(network, markOf(id)))
    return !hash || !!(await became(network, from, hash))
  }

  /** It has left. Circle vouches for it, and then it's handed over. */
  private async bring(t: Transfer) {
    const { stellar } = this.ours
    const age = Date.now() - (t.left ?? t.made)
    const all = (await passed(t.network, t.from, t.hash ?? '')) ?? []
    const ours = all.find((m) => m.message && dollarsIn(t.network, m.message)?.to === t.owner)
    if (ours?.there?.sure) return this.over(t, ours.there.hash, ours.message)
    // Their network can take back a block it had shown. Then it's looked for again.
    if (!all.length && age > 30 * MINUTE && !(await this.isStill(t)))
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
      if (hash) return this.over(t, hash, ours.message)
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
  private over(t: Transfer, here: string, paper = '') {
    const { units, fee } = dollarsIn(t.network, paper) ?? {}
    const came = units && fee !== undefined && fee < units ? String(units - fee) : undefined
    this.save({ ...t, state: 'here', here, came, waits: undefined })
    log('across-here', { from: t.from, seconds: Math.round((Date.now() - (t.left ?? t.made)) / 1_000) })
  }
}

/**
 * Meant for them, and worth carrying. Anyone can send a speck to anyone, and each one we hand over is paid for out of
 * what we spend on that person in a day.
 */
const isFor = (t: Transfer, l: LeftThere) => l.to === t.owner && l.units >= ACROSS.least
/** `all`: it has looked at everything there is so far. `failed`: it's there, and did nothing. */
interface Found {
  one?: LeftThere & { hash: string }
  all: boolean
  failed?: true
}
const isHash = (from: OtherId, h?: string) =>
  h === undefined || (from === 'solana' ? !!fromLetters(h, 64) : /^0x[0-9a-f]{64}$/.test(h))
const told = ({
  id,
  from,
  by,
  units,
  quick,
  state,
  made,
  left,
  hash,
  here,
  came,
  waits,
}: Transfer): Coming => ({
  ...{ id, from, by, units, quick, state, made },
  ...(left && { left }),
  ...(hash && { hash }),
  ...(here && { here }),
  ...(came && { came }),
  ...(waits && { waits }),
})
