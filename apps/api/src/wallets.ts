/** Opening a new wallet, and switching its old key off. Asked again and again, each does its work once. */

import { Transaction } from '@stellar/stellar-sdk'
import { isAddress } from '@stillmine/core/address'
import { carry, factoryCalls, guardAddress, payFor, readGuard } from '@stillmine/core/chain'
import { GUARD_CODES, RENEWALS } from '@stillmine/core/config'
import type { Reason } from '@stillmine/core/flow'
import type { Ours } from './carry/ours.ts'
import { log } from './log.ts'
import type { Settings } from './settings.ts'
import { type Waiting, waiting, wallets } from './store.ts'

export type Answer = { ok: true } | { ok: false; reason: Reason }
const refuse = (code: Reason['code'], detail?: string): Answer => ({ ok: false, reason: { code, detail } })
const DAY = 86_400_000
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')

export class Wallets {
  private readonly ours: Ours
  private readonly settings: Settings
  private busy = new Set<string>()
  constructor(ours: Ours, settings: Settings) {
    this.ours = ours
    this.settings = settings
  }

  /** Whose money a guard protects. Only for guards running our own code. */
  ownerOf = async (guard: string): Promise<string | undefined> => {
    const { network } = this.settings
    const saved = wallets.get(network, guard)
    if (saved) return saved.owner
    const state = await readGuard(this.ours.stellar, guard)
    if (!state?.owner || !GUARD_CODES.includes(state.code)) return undefined
    wallets.save({ network, guard, owner: state.owner, first: state.keys[0] ?? '' })
    return state.owner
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
        if (each >= opens.each || all >= opens.all) return refuse('limit')
        wallets.opened(network, p.visitor)
      }
      wallets.save({ network, guard, owner: p.owner, first: p.first })
      const make = factoryCalls(factory).create(p.first, 0)
      working = true
      void Promise.all([
        opened || this.ours.open(p.owner, gift),
        state || this.ours.carry((c) => carry(stellar, c.key, c.next, make)),
      ])
        .then(([a, b]) => log('opened', { network, address: !!a, guard: !!b }))
        .finally(() => this.busy.delete(guard))
      return { ok: true }
    } finally {
      if (!working) this.busy.delete(guard)
    }
  }

  /** The renewals are written down before the old key goes off: after that, they're what keeps the wallet working. */
  async lock(p: { guard: string; lock: string; renewals: string[] }): Promise<Answer> {
    const { network } = this.settings
    const { stellar, pool } = this.ours
    const owner = await this.ownerOf(p.guard)
    if (!owner) return refuse('not-allowed', 'Not one of our wallets')
    let lock: Transaction
    let renewals: Transaction[]
    try {
      lock = new Transaction(p.lock, stellar.network.passphrase)
      renewals = p.renewals.map((r) => new Transaction(r, stellar.network.passphrase))
    } catch {
      return refuse('not-allowed', 'Can’t be read')
    }
    const agreed = new Set<string>()
    let off = false
    for (const o of lock.operations) {
      if (o.type === 'changeTrust') continue
      if (o.type !== 'setOptions') return refuse('not-allowed', `We don’t send ${o.type}`)
      if (o.signer && 'preAuthTx' in o.signer && o.signer.preAuthTx)
        agreed.add(hex(o.signer.preAuthTx as Uint8Array))
      if (o.masterWeight === 0) off = true
    }
    if (lock.source !== owner || !off) return refuse('not-allowed', 'Not a lock for this wallet')
    if (
      renewals.length !== RENEWALS ||
      !renewals.every((r) => r.source === owner && agreed.has(hex(r.hash())))
    )
      return refuse('not-allowed', 'Its renewals don’t match')

    const list = renewals.map((r, i): Waiting => {
      const starts = r.ledgerBounds?.minLedger ?? 0
      return {
        network,
        owner,
        number: r.sequence,
        kind: 'renewal',
        starts,
        until: renewals[i + 1]?.ledgerBounds?.minLedger ?? starts,
        envelope: p.renewals[i] as string,
      }
    })
    waiting.replace(network, owner, list)
    const landed = await this.ours.land(payFor(stellar, pool.main, lock))
    log('locked', { network, landed })
    return landed ? { ok: true } : refuse('busy')
  }
}
