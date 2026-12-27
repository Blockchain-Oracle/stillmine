/** Opening a new wallet, and switching its old key off. Asked again and again, each does its work once. */

import type { Transaction } from '@stellar/stellar-sdk'
import { isAddress } from '@stillmine/core/address'
import {
  carry,
  codeOf,
  factoryCalls,
  guardAddress,
  hex,
  payFor,
  readAccount,
  readGuard,
  wouldWork,
} from '@stillmine/core/chain'
import { GUARD_CODES, type NetworkId, TIME } from '@stillmine/core/config'
import { type Reason, TODAY, TOO_DEAR } from '@stillmine/core/flow'
import { NotAllowed, readAllow, readLock } from './carry/allowed.ts'
import type { Ours } from './carry/ours.ts'
import { log } from './log.ts'
import type { Settings } from './settings.ts'
import { jobs, papers, perVisitor, spent, wallets } from './store.ts'

export type Answer = { ok: true } | { ok: false; reason: Reason }
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms))
const refuse = (code: Reason['code'], detail?: string): Answer => ({ ok: false, reason: { code, detail } })
const MINUTE = 60_000
const DAY = 1_440 * MINUTE
/** On top of what a call needs, in smallest units: its own place in a block. */
const PLENTY = 1_000_000n
/** Tries at switching one old key off, in a day. Each costs us, even one Stellar refuses. */
const LOCKS = 20

/** Renewals, as we write them down. */
export function waiting(
  network: NetworkId,
  owner: string,
  list: { transaction: Transaction; hash: string }[],
) {
  const starts = list.map((r) => r.transaction.ledgerBounds?.minLedger ?? 0)
  return list.map(({ transaction, hash }, i) => ({
    network,
    owner,
    hash,
    number: transaction.sequence,
    kind: 'renewal' as const,
    starts: starts[i] ?? 0,
    until: starts[i + 1] ?? starts[i] ?? 0,
    envelope: transaction.toXdr(),
  }))
}

export class Wallets {
  private readonly ours: Ours
  private readonly settings: Settings
  private busy = new Set<string>()
  private readonly keys = new Map<string, { at: number; keys: string[] }>()
  constructor(ours: Ours, settings: Settings) {
    this.ours = ours
    this.settings = settings
  }

  /** Whose money a guard protects, as the guard itself says. Nothing for one that isn't running our own code. */
  guardOf = async (guard: string): Promise<{ owner?: string } | undefined> => {
    const { network } = this.settings
    const known = wallets.ownerOf(network, guard)
    if (known) return { owner: known }
    const state = await this.read(guard)
    if (!state) return undefined
    if (state.owner) wallets.protects(network, guard, state.owner)
    return { owner: state.owner }
  }
  /** One that's there is believed for a minute. One that isn't is looked up again, as it may have just been let in. */
  holds = async (guard: string, key: string): Promise<boolean> => {
    const before = this.keys.get(guard)
    if (before && Date.now() - before.at < MINUTE && before.keys.includes(key)) return true
    return !!(await this.read(guard))?.keys.includes(key)
  }
  /** Whether an address's own key still works. */
  isOpen = async (owner: string): Promise<boolean> => (await readAccount(this.ours.stellar, owner)).oldKey > 0
  private readonly coins = new Set<string>()
  isCoin = async (contract: string): Promise<boolean> => {
    if (this.coins.has(contract)) return true
    const look = () => codeOf(this.ours.stellar, contract)
    // One of their servers may not know a coin yet that was made a moment ago.
    const code = (await look()) ?? (await pause(TIME.seen).then(look))
    if (code === 'coin' && this.coins.size < 10_000) this.coins.add(contract)
    return code === 'coin'
  }
  private async read(guard: string) {
    const state = await readGuard(this.ours.stellar, guard)
    if (!state || !GUARD_CODES.includes(state.code)) return undefined
    this.keys.set(guard, { at: Date.now(), keys: state.keys })
    if (this.keys.size > 10_000) this.keys.delete(this.keys.keys().next().value as string)
    return state
  }

  /** The address gets its first XLM and its guard is made, side by side in the same block. */
  async open(p: { owner: string; first: string; visitor: string[] }): Promise<Answer> {
    const { network, opens, own, gift, gifts, starts } = this.settings
    const { stellar } = this.ours
    if (!isAddress(p.owner) || !/^[0-9a-f]{64}$/.test(p.first)) return refuse('not-allowed')
    const { factory, passphrase } = stellar.network
    const guard = guardAddress(factory, p.first, 0, passphrase)
    if (this.busy.has(guard)) return { ok: true }
    this.busy.add(guard)
    let working = false
    try {
      const [state, opened] = await Promise.all([
        readGuard(stellar, guard),
        stellar
          .ask((s) => s.getAccountEntry(p.owner))
          .then(
            () => true,
            (e) => {
              if (/not found/i.test(String(e?.message)) || e?.code === 404) return false
              throw e
            },
          ),
      ])
      if (state?.owner && state.owner !== p.owner)
        return refuse('not-allowed', 'This key already has a wallet')
      if (!state || !opened) {
        const [what, most] = opened ? (['own', own] as const) : (['wallet', opens] as const)
        if (!perVisitor.may(network, what, p.visitor, most))
          return refuse('limit', opened ? TODAY : 'none-today')
        if (!opened && spent.ever(network, 'gift') + gift > gifts) return refuse('limit', 'none-left')
        if (spent.today(network, 'setup') >= starts.all) return refuse('limit', TODAY)
        perVisitor.add(network, what, p.visitor)
        // Counted before it goes, so asking many times at once gets nobody more.
        if (!opened) this.ours.paid('gift', gift)
        if (!state) wallets.made(network, guard)
      }
      const make = factoryCalls(factory).create(p.first, 0)
      working = true
      void Promise.all([
        opened || this.ours.open(p.owner, gift),
        state || this.ours.carry('setup', (c) => carry(stellar, c.key, c.next, make)),
      ])
        .then(([a, b]) => {
          if (!a) this.ours.paid('gift', -gift)
          log('opened', { network, address: !!a, guard: !!b })
        })
        .finally(() => this.busy.delete(guard))
      return { ok: true }
    } finally {
      if (!working) this.busy.delete(guard)
    }
  }

  /** What an address allowed in its own wallet. It's written down like any other, as its safe is in there too. */
  async allow(p: { guard: string; allow: string }): Promise<Answer> {
    const { network, most, each } = this.settings
    const { stellar, pool } = this.ours
    const newest = await this.ours.blocks.now()
    let read: Awaited<ReturnType<typeof readAllow>>
    try {
      const guards = { of: this.guardOf, holds: this.holds, open: this.isOpen, coin: this.isCoin }
      read = await readAllow(p, stellar.network, newest, guards)
    } catch (e) {
      if (e instanceof NotAllowed) return refuse(e.code, e.message)
      throw e
    }
    const { transaction, owner, kind, call, gives } = read
    const who = `allow ${p.guard}`
    if (wallets.openedSince(network, who, Date.now() - DAY).each >= LOCKS) return refuse('limit', TODAY)
    const outer = payFor(stellar, pool.main, transaction)
    if (BigInt(outer.fee) > most + each * BigInt(gives)) return refuse('not-allowed', TOO_DEAR)
    const units = this.ours.priceOf(outer)
    const what = this.ours.kindOf(false, p.guard)
    if (!this.ours.may(what, p.guard, { units, gives })) return refuse('limit', TODAY)
    wallets.opened(network, who)
    // The server we ask may be a block behind, so a no here may pass.
    const least = await wouldWork(stellar, transaction)
    if (least === undefined) return refuse('busy', 'It wouldn’t work right now')
    if (units > least * 3n + PLENTY) return refuse('not-allowed', 'It offers more than it needs')
    wallets.brings(network, p.guard, gives)
    const id = hex(transaction.hash()).slice(0, 32)
    this.ours.hold(id, what, p.guard, units)
    const why = await this.ours.land(outer, what, p.guard).finally(() => this.ours.free(id))
    log('allowed', { network, landed: !why, ...(why && { why }) })
    if (why) return refuse('busy', why)
    jobs.save({
      ...{ network, id, guard: p.guard, owner, kind, call, approvals: [], until: 0, state: 'happened' },
      ...{ public: true, hash: hex(outer.hash()), block: await this.ours.blocks.now(), made: Date.now() },
    })
    return { ok: true }
  }

  /**
   * The renewals are written down before the old key goes off: after that, they're what keeps the wallet working.
   * They only count once the account on Stellar has agreed to them.
   */
  async lock(p: { guard: string; lock: string; renewals: string[] }): Promise<Answer> {
    const { network } = this.settings
    const { stellar, pool } = this.ours
    const owner = (await this.guardOf(p.guard))?.owner
    if (!owner) return refuse('not-allowed', 'Not one of our wallets')
    let read: ReturnType<typeof readLock>
    try {
      const account = await readAccount(stellar, owner)
      const when = { apart: this.settings.apart, newest: await this.ours.blocks.now() }
      read = readLock({ ...p, owner }, account, stellar.network.passphrase, when)
    } catch (e) {
      if (e instanceof NotAllowed) return refuse('not-allowed', e.message)
      throw e
    }
    const who = `lock ${p.guard}`
    if (wallets.openedSince(network, who, Date.now() - DAY).each >= LOCKS) return refuse('limit', TODAY)
    wallets.opened(network, who)
    papers.offer(waiting(network, owner, read.renewals))
    const why = await this.ours.land(payFor(stellar, pool.main, read.lock), 'setup')
    log('locked', { network, landed: !why, ...(why && { why }) })
    if (!why) {
      wallets.locked(network, owner, p.guard)
      void this.settled(owner)
      return { ok: true }
    }
    await this.settle(owner)
    return refuse(/LowReserve/i.test(why) ? 'too-little' : 'busy', why)
  }

  /** Asks the account which renewals it agreed to, and which can't be used anymore. The others are kept. */
  async settle(owner: string): Promise<boolean> {
    try {
      const { network } = this.settings
      const { oldKey, signers, sequence } = await readAccount(this.ours.stellar, owner)
      if (oldKey > 0) return false
      papers.settle(network, owner, { agreed: signers.map((s) => s.id), at: sequence })
      const its = wallets.guardsOf(network, owner)
      if (!signers.some((s) => s.kind === 'approved')) {
        // They left, without telling us. A normal key opens it now.
        if (signers.some((s) => s.kind === 'key' && s.weight > 0))
          for (const g of its) wallets.left(network, g)
        return true
      }
      // The device may have locked it without us. Then it's the last one we were making, unless one is ours already.
      const last = its.some(this.ours.isOurs) ? undefined : its.findLast((g) => wallets.isNew(network, g))
      if (last) wallets.locked(network, owner, last)
      return true
    } catch (e) {
      log('not-settled', { why: String(e) })
      return false
    }
  }
  /** We know it's locked. The server we ask may need a moment to know it too. */
  private async settled(owner: string) {
    for (let i = 0; i < 6 && !(await this.settle(owner)); i++) await pause(2_000)
  }

  /** The ones we never heard back about: after a restart, or because what we read was a little behind. */
  async resume() {
    for (const owner of papers.undecided(this.settings.network, Date.now() - DAY)) await this.settle(owner)
  }
}
