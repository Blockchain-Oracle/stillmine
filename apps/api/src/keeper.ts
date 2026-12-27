/**
 * Keeps locked wallets working with nobody there, and brings home the money of links nobody took. Each has agreed to four renewals, 160 days apart. When one's block
 * comes, we send it. It gets one try on Stellar, so everything that could stop it is looked at first.
 */
import { scValToNative, type Transaction, TransactionBuilder, type xdr } from '@stellar/stellar-sdk'
import {
  contractKey,
  dueHome,
  keepAwake,
  LONGEST,
  makeContract,
  payFor,
  readAccount,
  readCall,
  readPermissions,
  rest,
  type Stellar,
  shared,
  touches,
  wake,
} from '@stillmine/core/chain'
import { TODAY } from '@stillmine/core/flow'
import type { Answer } from '@stillmine/core/server'
import type { Ours } from './carry/ours.ts'
import { log } from './log.ts'
import type { Settings } from './settings.ts'
import { type Cost, type LinkRow, links, type Paper, papers, perVisitor, spent, wallets } from './store.ts'
import type { Wallets } from './wallets.ts'

const MINUTE = 60_000
const WEEK = 7 * 1_440 * MINUTE
/** Blocks until another look at one that would have failed: about an hour. */
const AGAIN = 720
const AT_ONCE = 5
/**
 * Blocks: 150 days. What every wallet shares is paid for 180 days ahead, once a month. So if we stopped from one day to
 * the next, it would still work for five months.
 */
const EARLY = 2_592_000

export class Keeper {
  private readonly ours: Ours
  private readonly wallets: Wallets
  private readonly settings: Settings
  private turning = false
  private readonly readying = new Map<string, Promise<Answer>>()
  /** When the shared contracts were last looked at. */
  private cared = 0
  constructor(p: { ours: Ours; wallets: Wallets; settings: Settings }) {
    this.ours = p.ours
    this.wallets = p.wallets
    this.settings = p.settings
  }

  start(every = this.settings.look) {
    const look = () => void this.round().catch((e) => log('keeper-stopped', { why: String(e) }))
    look()
    setInterval(look, every).unref()
  }

  private async round() {
    if (this.turning) return
    this.turning = true
    try {
      if (Date.now() - this.cared > 60 * MINUTE) {
        await this.wallets.resume()
        await this.counts()
        await this.wakeAll(await shared(this.ours.stellar), { soon: EARLY, to: LONGEST })
        this.cared = Date.now()
      }
      const waiting = links.due(this.settings.network)
      for (let i = 0; i < waiting.length; i += AT_ONCE)
        await Promise.all(
          waiting.slice(i, i + AT_ONCE).map((l) => this.bring(l).catch((e) => this.notYet(l, String(e)))),
        )
      const due = papers.due(this.settings.network, await this.ours.blocks.now())
      for (let i = 0; i < due.length; i += AT_ONCE)
        await Promise.all(
          due.slice(i, i + AT_ONCE).map((p) => this.renew(p).catch((e) => this.later(p, String(e)))),
        )
    } finally {
      this.turning = false
    }
  }

  /** Says when our own money is running out. Without it nothing is carried, and what every wallet shares isn't paid for. */
  private async counts() {
    const { stellar, pool } = this.ours
    const { xlm } = await readAccount(stellar, pool.main.publicKey())
    this.short = xlm < this.settings.low
    if (this.short) log('running-low', { network: this.settings.network, xlm: Number(xlm) / 1e7 })
  }
  /** We need more XLM soon. Whoever watches our server sees it on `/health`. */
  short = false

  private notYet(l: LinkRow, why: string, ms = 5 * MINUTE) {
    links.later(l, ms)
    log('link-later', { network: l.network, id: l.id, why: why.slice(0, 300) })
  }
  /** Its date has come. If somebody took the money, or its owner fetched it, there's nothing left to do. */
  private async bring(l: LinkRow) {
    const { stellar, pool } = this.ours
    const due = await dueHome(stellar, { ...l.link, owner: l.owner })
    if (due === 'over') return void links.over(l)
    // Their address can't hold this coin just now. They see it in their history, and can fix it.
    if (due === 'later') return this.notYet(l, 'Its owner has no room for it', 60 * MINUTE)
    // Four were refused. From here their passkey does it, and their history offers that.
    if (due === 'used-up') {
      log('link-stuck', { network: l.network, id: l.id })
      return void links.over(l)
    }
    const no = await this.ours.land(payFor(stellar, pool.main, due), 'pay', l.guard)
    log('link-home', { network: l.network, id: l.id, landed: !no, ...(no && { why: no }) })
    if (no) this.notYet(l, no, MINUTE)
    else links.over(l)
  }

  private async later(p: Paper, why: string) {
    papers.later(p, (await this.ours.blocks.now()) + AGAIN)
    log('renewal-later', { network: p.network, hash: p.hash, why: why.slice(0, 300) })
  }

  private async renew(p: Paper) {
    const { stellar, pool } = this.ours
    // Between a change's opening and its end, the account has forgotten these. It knows best.
    const account = await readAccount(stellar, p.owner)
    if (!account.signers.some((s) => s.id === p.hash)) {
      await this.wallets.settle(p.owner)
      return this.later(p, 'The account doesn’t agree to it now')
    }
    // Anyone can write themselves new ones that are due at once. Everything past here costs us.
    const who = `renew ${p.owner}`
    const { each: sent } = wallets.openedSince(p.network, who, Date.now() - WEEK)
    if (sent >= this.settings.renews) return this.later(p, 'Enough for one week')
    // The first of these is ours, if any is. Waiting a day does no harm: a permission outlives its renewal by thirteen.
    const guards = wallets.guardsOf(p.network, p.owner)
    const guard = guards.find(this.ours.isOurs) ?? guards[0] ?? p.owner
    const { renewals } = this.settings
    if (spent.today(p.network, 'renewal') >= renewals.all) return this.later(p, 'Enough for today')
    if (!this.ours.isOurs(guard) && spent.byStrangers(p.network, 'renewal') >= renewals.strangers)
      return this.later(p, 'Enough for strangers today')
    const t = TransactionBuilder.fromXdr(p.envelope, stellar.network.passphrase) as Transaction
    if (!(await this.needed(t, p.owner))) return this.later(p, 'Its permissions last for months')
    const things = touches(t)
    const { most, each } = this.settings
    await this.wakeAll(things, { most: most + each * BigInt(things.length), owner: p.owner, guard })
    const why = await wouldFail(stellar, t)
    if (why) return this.later(p, why)
    wallets.opened(p.network, who)
    const no = await this.ours.land(payFor(stellar, pool.main, t), 'renewal', guard)
    log('renewed', { network: p.network, hash: p.hash, landed: !no, ...(no && { why: no }) })
    // If it can still be sent, it isn't tried again a minute later.
    if (no) papers.later(p, (await this.ours.blocks.now()) + AGAIN)
    await this.wallets.settle(p.owner)
  }

  /** Anyone can write one that's due at once. It's only worth paying for when a permission is about to end. */
  private async needed(t: Transaction, owner: string) {
    const [only] = t.operations
    if (only?.type !== 'invokeHostFunction') return false
    const call = readCall(only.func)
    const coins = (scValToNative(call.args[0] as xdr.ScVal) as [string, string][]).map(([, of]) => of)
    const [now, stand] = await Promise.all([
      this.ours.blocks.now(),
      readPermissions(this.ours.stellar, coins, owner, call.contract),
    ])
    return stand.some((s) => s.amount <= 0n || s.until - now < this.settings.soon)
  }

  /**
   * `most`: what it may cost us, in smallest units. Only what every wallet shares has no limit. `owner`: whose renewal
   * needs it. It's counted before we pay, because a renewal that names sleeping things can still fail afterwards.
   */
  private async wakeAll(
    keys: xdr.LedgerKey[],
    p: { soon?: number; to?: number; most?: bigint; owner?: string; guard?: string; what?: Cost } = {},
  ) {
    const { soon, to, most, owner, guard, what = 'renewal' } = p
    const { stellar } = this.ours
    const { asleep, tired } = await rest(stellar, keys, soon)
    if (owner && (asleep.length || tired.length)) {
      const { network, wakes } = this.settings
      const who = `wake ${owner}`
      if (wallets.openedSince(network, who, Date.now() - WEEK).each >= wakes)
        throw new Error('Enough waking for one week')
      wallets.opened(network, who)
    }
    const within = async (t: Promise<Transaction>) => {
      if (most !== undefined && BigInt((await t).fee) > most) throw new Error('Costs too much to wake')
      return t
    }
    if (
      asleep.length &&
      !(await this.ours.carry(what, (c) => within(wake(stellar, c.key, c.next, asleep)), guard))
    )
      throw new Error('Could not wake its contracts')
    if (tired.length)
      await this.ours.carry(what, (c) => within(keepAwake(stellar, c.key, c.next, tired, to)), guard)
    if (asleep.length || tired.length) log('woken', { asleep: asleep.length, tired: tired.length })
  }

  /** Before a wallet can add a coin, the coin's contract has to exist and be awake. Two who ask at once wait for one. */
  ready(coin: string, visitor: string[]): Promise<Answer> {
    const same = this.readying.get(coin)
    if (same) return same
    const mine = this.make(coin, visitor).finally(() => this.readying.delete(coin))
    this.readying.set(coin, mine)
    return mine
  }

  private async make(coin: string, visitor: string[]): Promise<Answer> {
    const { network, coins, most } = this.settings
    const { stellar } = this.ours
    const key = contractKey(coin, stellar.network.passphrase)
    const { entries } = await stellar.ask((s) => s.getLedgerEntries(key))
    const { asleep, tired } = await rest(stellar, [key])
    if (entries.length && !asleep.length && !tired.length) return { ok: true }
    if (!entries.length) {
      // Only a coin that exists. Anyone can make up a name, and that mustn't use up the day for everyone.
      const [code, issuer] = coin.split(':')
      const r = await fetch(`${stellar.network.horizon}/assets?asset_code=${code}&asset_issuer=${issuer}`, {
        signal: AbortSignal.timeout(8_000),
      })
      const found =
        r.ok && ((await r.json()) as { _embedded: { records: unknown[] } })._embedded.records.length > 0
      if (!found) return { ok: false, reason: { code: 'not-accepted', detail: 'No such coin' } }
    }
    // Everything past here costs us. Looked up and counted in one go, so asking many times at once gets nobody more.
    if (!perVisitor.may(network, 'coin', visitor, coins))
      return { ok: false, reason: { code: 'limit', detail: TODAY } }
    perVisitor.add(network, 'coin', visitor)
    if (entries.length) {
      // From what's there for new wallets and coins. A day of these mustn't put off anybody's renewal.
      await this.wakeAll([key], { most, what: 'setup' })
      return { ok: true }
    }
    const made = await this.ours.carry('setup', (c) => makeContract(stellar, c.key, c.next, coin))
    log('coin', { network, coin, made })
    return made ? { ok: true } : { ok: false, reason: { code: 'busy' } }
  }
}

/**
 * The dry run of a renewal. "It passed" isn't enough: what it asked for when it was signed must still be enough, and
 * it must still give something. A renewal is used up either way.
 */
async function wouldFail(stellar: Stellar, t: Transaction): Promise<string | undefined> {
  const answer = await stellar.ask((s) => s.simulateTransaction(t))
  if ('error' in answer) return answer.error
  const signed = (t.toEnvelope().value as { tx: xdr.Transaction }).tx.ext
  if (signed.type !== 'sorobanData') return 'Not a renewal'
  const [has, needs] = [signed.value, answer.transactionData.build()]
  for (const k of ['instructions', 'diskReadBytes', 'writeBytes'] as const)
    if (needs.resources[k] > has.resources[k]) return `It needs more ${k} than it asked for`
  if (needs.resourceFee > has.resourceFee) return 'It costs more than it offered'
  const names = (d: xdr.SorobanTransactionData) => {
    const { readOnly, readWrite } = d.resources.footprint
    return { all: [...readOnly, ...readWrite], writes: [...readWrite] }
  }
  const [mine, now] = [names(has), names(needs)]
  const missing = (list: xdr.LedgerKey[], from: xdr.LedgerKey[]) => {
    const known = new Set(from.map((k) => k.toXdr('base64')))
    return list.some((k) => !known.has(k.toXdr('base64')))
  }
  if (missing(now.all, mine.all) || missing(now.writes, mine.writes)) return 'It touches something new'
  const failed = answer.result ? (scValToNative(answer.result.retval) as unknown[]) : []
  const [call] = t.operations
  const asked =
    call?.type === 'invokeHostFunction' ? (scValToNative(readCall(call.func).args[0] as xdr.ScVal) as []) : []
  return failed.length && failed.length === asked.length ? 'No coin would take it' : undefined
}
