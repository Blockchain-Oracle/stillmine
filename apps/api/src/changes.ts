/**
 * Finishing changes to locked wallets. Once we've said yes, the person can close everything: the papers are on disk,
 * and what to do next is always read from the account on Stellar, never from where we think we were. We only get them
 * once the guard has the next way in, so nothing we do or don't do can leave an account nobody can open again.
 */
import {
  type AccountState,
  type GuardState,
  payFor,
  readAccount,
  readGuard,
  readPermissions,
  signedFor,
} from '@stillmine/core/chain'
import { type End, next, type Paper, type Parts } from '@stillmine/core/change/steps'
import { SITES } from '@stillmine/core/config'
import { type Reason, TODAY } from '@stillmine/core/flow'
import type { Answer, Changed, ChangePapers } from '@stillmine/core/server'
import { agreedTo, costOf, NotAllowed, readChange } from './carry/allowed.ts'
import type { Ours } from './carry/ours.ts'
import { log } from './log.ts'
import type { Settings } from './settings.ts'
import { type ChangeRow, changes, papers, spent, wallets } from './store.ts'
import { coinsIn, type Wallets, waiting } from './wallets.ts'

const DAY = 86_400_000
/** Before the account is open, giving up is free. After, only its own end can stop it. */
const GIVE_UP = 180_000
const PACE = 800
/** While one is open for a site, how often we look whether somebody else closed it. */
const LOOK = 15_000
const SLOW = 15_000
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
const refuse = (code: Reason['code'], detail?: string): Answer => ({ ok: false, reason: { code, detail } })

export class Changes {
  private readonly busy = new Set<string>()
  private readonly off = new Set<string>()
  /** Open for another site right now. */
  private readonly open = new Set<string>()
  private readonly ours: Ours
  private readonly wallets: Wallets
  private readonly settings: Settings
  constructor(p: { ours: Ours; wallets: Wallets; settings: Settings }) {
    this.ours = p.ours
    this.wallets = p.wallets
    this.settings = p.settings
  }

  async take(p: ChangePapers): Promise<Answer> {
    const { network } = this.settings
    const { stellar } = this.ours
    const owner = (await this.wallets.guardOf(p.guard))?.owner
    if (!owner) return refuse('not-allowed', 'Not one of our wallets')
    let read: Parts
    let most: number
    /** What it will keep once a new coin is in. */
    let adds = 0
    try {
      const when = { apart: this.settings.apart, newest: await this.ours.blocks.now() }
      read = readChange(p, owner, stellar.network.passphrase, when)
      const [account, guard] = await Promise.all([readAccount(stellar, owner), readGuard(stellar, p.guard)])
      // The device did it without us. We only keep the renewals, so that part still happens by itself.
      if (read.renewals.length && read.after.every((id) => account.signers.some((s) => s.id === id))) {
        papers.offer(waiting(network, owner, read.renewals))
        await this.wallets.settle(owner)
        return { ok: true }
      }
      if (changes.get(network, read.id)) return { ok: true }
      agreedTo(read, account)
      if (!guard || !hasNext(guard, read)) return refuse('not-allowed', 'The guard has no way back in yet')
      most = Number(costOf(read))
      const coins = coinsIn(read.middle.map((m) => m.transaction))
      if (coins) adds = account.things + coins
    } catch (e) {
      if (e instanceof NotAllowed) return refuse('not-allowed', e.message)
      throw e
    }
    if (this.busy.has(owner)) return refuse('busy', 'Another change is running')
    // Past these the device does it alone and pays for it, so nobody is stuck. It's money that's counted, before it's
    // spent: one change can carry many steps, and many can be asked for at once.
    const { each, all, strangers } = changes.since(network, p.guard, Date.now() - DAY)
    const may = this.settings.changes
    if (each + most > may.each || all + most > may.all) return refuse('limit', TODAY)
    // Anyone can make a wallet without us, as many as they like. Together they never use up everyone else's day.
    if (!this.ours.isOurs(p.guard) && strangers + most > may.strangers) return refuse('limit', TODAY)
    const row: ChangeRow = {
      network,
      id: read.id,
      owner,
      guard: p.guard,
      papers: p,
      state: 'running',
      made: Date.now(),
      most,
    }
    papers.offer(waiting(network, owner, read.renewals))
    changes.save(row)
    // Before the coin is there, so what they can use never dips.
    if (adds) void this.wallets.cover(owner, p.guard, adds)
    void this.run(row, read)
    return { ok: true }
  }

  told(id: string): Changed | undefined {
    const r = changes.get(this.settings.network, id)
    const left =
      r?.state === 'running' && this.open.has(id) && !this.off.has(id) ? this.closes(r) - Date.now() : 0
    return r && { state: r.state, ...(r.reason && { reason: r.reason }), ...(left > 0 && { left }) }
  }

  /** When an address that's open for another site is closed. From what's on disk, so a restart changes nothing. */
  private closes = ({ made }: ChangeRow) => made + SITES.opens + this.settings.stays

  /** They changed their mind. Once the account is open it has to be closed, so then it goes on to that. */
  callOff(id: string) {
    if (changes.get(this.settings.network, id)?.state === 'running') this.off.add(id)
  }

  /** After a restart: everything we promised and didn't finish. */
  resume() {
    const { passphrase } = this.ours.stellar.network
    for (const row of changes.running(this.settings.network))
      try {
        if (row.papers)
          void this.run(
            row,
            readChange(row.papers, row.owner, passphrase, { apart: this.settings.apart, newest: 0 }),
          )
      } catch (e) {
        // One we can't read must not keep the server down, with everyone else's in it. Their device has to know.
        log('change-unread', { network: row.network, id: row.id, why: String(e) })
        this.end(row, 'stopped', { code: 'busy' })
      }
  }

  private end(row: ChangeRow, state: 'closed' | 'stopped', reason?: Reason) {
    this.off.delete(row.id)
    this.open.delete(row.id)
    // What it really cost, in place of what was held back for it. One that was called off gives it all back.
    const most = Number(spent.by(row.network, 'change', row.guard, row.made - 1))
    changes.save({ ...row, papers: undefined, state, reason, most })
    const why = reason && [reason.code, reason.detail].filter(Boolean).join(' ')
    const [held, cost] = [row.most / 1e7, most / 1e7]
    log('change', { network: row.network, state, held, cost, ms: Date.now() - row.made, ...(why && { why }) })
    void this.wallets.settle(row.owner)
  }

  private async run(row: ChangeRow, parts: Parts) {
    if (this.busy.has(row.owner)) return
    this.busy.add(row.owner)
    try {
      // Whatever goes wrong, an account must not stay open because of it.
      while (!(await this.finish(row, parts).catch((e) => this.trouble(row, e)))) await wait(SLOW)
    } finally {
      this.busy.delete(row.owner)
    }
  }

  private trouble(row: ChangeRow, e: unknown) {
    log('change-stopped', { network: row.network, id: row.id, why: String(e) })
    return false
  }

  /** Goes on until it's over, one way or the other. */
  private async finish(row: ChangeRow, parts: Parts): Promise<true> {
    const { stellar } = this.ours
    const sent = new Set<string>()
    /** When we last tried to open it, and whether that worked. What we read can be a few seconds behind. */
    let tried = 0
    let began = false
    const over = (why: End) => {
      if (why === 'over') {
        if (parts.leaves) wallets.left(row.network, row.guard)
        this.end(row, 'closed')
      } else this.end(row, 'stopped', WHY[why])
      return true as const
    }
    for (let failures = 0; ; await wait(PACE)) {
      const [account, guard, left] = await Promise.all([
        readAccount(stellar, row.owner).catch(() => undefined),
        readGuard(stellar, row.guard).catch(() => undefined),
        parts.releases.length
          ? readPermissions(stellar, parts.releases, row.owner, row.guard).catch(() => undefined)
          : [],
      ])
      if (!account || !guard || !left) continue
      const open = account.signers.some((s) => parts.strong.includes(s.id))
      const n = next(parts, account, {
        stored: hasNext(guard, parts),
        released: left.every((x) => x.amount === 0n),
        sent,
        stays: !this.off.has(row.id) && Date.now() < this.closes(row),
      })
      if (n.do === 'wait') {
        this.open.add(row.id)
        const next = Math.min(this.closes(row), Date.now() + LOOK)
        while (!this.off.has(row.id) && Date.now() < next) await wait(PACE / 4)
        continue
      }
      if (n.do === 'stop') return over(n.why)
      // The guard lost the next way in. Whoever holds a key has to sign a new end, if it's open.
      if (n.do === 'store') return over(open ? 'dead' : 'overtaken')
      if (!open && !began && (this.off.has(row.id) || Date.now() - row.made > GIVE_UP)) {
        if (Date.now() - tried < SLOW) continue
        this.end(row, 'stopped', { code: 'busy' })
        return true
      }
      const why = await this.land(n.paper, account, row.guard)
      if (n.as === 'opening') {
        tried = Date.now()
        began ||= !why
      }
      // A step in the middle is tried once. The closing is tried for as long as it can still work.
      if (n.as === 'middle') sent.add(n.paper.hash)
      else if (why && ++failures > 3) await wait(SLOW)
    }
  }

  private async land({ transaction, hash }: Paper, account: AccountState, guard: string) {
    const { stellar, pool } = this.ours
    const why = await this.ours.land(
      payFor(stellar, pool.main, signedFor(transaction, account)),
      'change',
      guard,
    )
    if (why) log('change-step', { hash, why })
    return why
  }
}

/** The guard holds a way in that the account will agree to in the end. Someone leaving needs none. */
const hasNext = (guard: GuardState, p: Parts) => p.leaves || guard.safes.some((s) => p.after.includes(s.id))

const WHY: Record<Exclude<End, 'over'>, Reason> = {
  strangers: { code: 'not-allowed', detail: 'strangers' },
  overtaken: { code: 'not-allowed', detail: 'overtaken' },
  dead: { code: 'busy', detail: 'open' },
  'too-little': { code: 'too-little' },
}
