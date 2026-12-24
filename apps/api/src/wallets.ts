/** Opening a new wallet, and switching its old key off. Asked again and again, each does its work once. */

import type { Transaction } from '@stellar/stellar-sdk'
import { isAddress } from '@stillmine/core/address'
import { carry, factoryCalls, guardAddress, payFor, readAccount, readGuard } from '@stillmine/core/chain'
import { GUARD_CODES, type NetworkId } from '@stillmine/core/config'
import type { Reason } from '@stillmine/core/flow'
import { NotAllowed, readLock } from './carry/allowed.ts'
import type { Ours } from './carry/ours.ts'
import { log } from './log.ts'
import type { Settings } from './settings.ts'
import { papers, wallets } from './store.ts'

export type Answer = { ok: true } | { ok: false; reason: Reason }
const refuse = (code: Reason['code'], detail?: string): Answer => ({ ok: false, reason: { code, detail } })
const DAY = 86_400_000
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
  constructor(ours: Ours, settings: Settings) {
    this.ours = ours
    this.settings = settings
  }

  /** Whose money a guard protects, as the guard itself says. Nothing for one that isn't running our own code. */
  guardOf = async (guard: string): Promise<{ owner?: string } | undefined> => {
    const { network } = this.settings
    const known = wallets.ownerOf(network, guard)
    if (known) return { owner: known }
    const state = await readGuard(this.ours.stellar, guard)
    if (!state || !GUARD_CODES.includes(state.code)) return undefined
    if (state.owner) wallets.protects(network, guard, state.owner)
    return { owner: state.owner }
  }

  /** The address gets its first XLM and its guard is made, side by side in the same block. */
  async open(p: { owner: string; first: string; visitor: string }): Promise<Answer> {
    const { network, opens, gift } = this.settings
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
        const { each, all } = wallets.openedSince(network, p.visitor, Date.now() - DAY)
        if (each >= opens.each || all >= opens.all || this.ours.tight) return refuse('limit')
        wallets.opened(network, p.visitor)
      }
      const make = factoryCalls(factory).create(p.first, 0)
      working = true
      void Promise.all([
        opened || this.ours.open(p.owner, gift),
        state || this.ours.carry((c) => carry(stellar, c.key, c.next, make)),
      ])
        .then(([a, b]) => {
          if (a && !opened) this.ours.paid(gift)
          log('opened', { network, address: !!a, guard: !!b })
        })
        .finally(() => this.busy.delete(guard))
      return { ok: true }
    } finally {
      if (!working) this.busy.delete(guard)
    }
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
      read = readLock({ ...p, owner }, account, stellar.network.passphrase, this.settings.apart)
    } catch (e) {
      if (e instanceof NotAllowed) return refuse('not-allowed', e.message)
      throw e
    }
    const who = `lock ${p.guard}`
    if (wallets.openedSince(network, who, Date.now() - DAY).each >= LOCKS) return refuse('limit')
    wallets.opened(network, who)
    papers.offer(waiting(network, owner, read.renewals))
    const why = await this.ours.land(payFor(stellar, pool.main, read.lock))
    log('locked', { network, landed: !why, ...(why && { why }) })
    await this.settle(owner)
    if (!why) return { ok: true }
    return refuse(/LowReserve/i.test(why) ? 'too-little' : 'busy', why)
  }

  /** Asks the account which renewals it agreed to, and which can't be used anymore. The others are kept. */
  async settle(owner: string) {
    try {
      const { oldKey, signers, sequence } = await readAccount(this.ours.stellar, owner)
      if (oldKey === 0)
        papers.settle(this.settings.network, owner, { agreed: signers.map((s) => s.id), at: sequence })
    } catch (e) {
      log('not-settled', { why: String(e) })
    }
  }

  /** The ones we never heard back about: after a restart, or because what we read was a little behind. */
  async resume() {
    for (const owner of papers.undecided(this.settings.network, Date.now() - DAY)) await this.settle(owner)
  }
}
