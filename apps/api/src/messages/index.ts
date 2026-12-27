/**
 * Messages for a phone whose app is closed: money came, a loan is getting close to being sold, a site is asking for
 * something. Nothing else, ever. What they say is only what everybody can read on Stellar, or what a site calls itself.
 */
import { isAddress } from '@stillmine/core/address'
import type { Stellar } from '@stillmine/core/chain'
import type { NetworkId } from '@stillmine/core/config'
import { FIRST_COINS, LEND, NETWORKS, OTHERS } from '@stillmine/core/config'
import { hasLoan, isClose, loanOf, poolPrices, readPool, sidesOf } from '@stillmine/core/earn'
import { fromUnits } from '@stillmine/core/money'
import { isLanguage, type Language } from '@stillmine/core/say'
import type { PhoneKind } from '@stillmine/core/server'
import { short } from '@stillmine/core/words'
import type { Message as Live } from '../live.ts'
import { log } from '../log.ts'
import { isListed } from '../public.ts'
import { type Message, type Send, senders } from './send.ts'
import { type Phone, type Wanted, wants, warned } from './store.ts'
import { type News, saying } from './words.ts'

const MINUTE = 60_000
const DAY = 1_440 * MINUTE
/** More addresses than one phone has, and more sites than one is connected to. */
const ADDRESSES = 64
const SITES = 64
/** Times an hour that one address is told of money from the same sender. Anyone can send a speck a hundred times over. */
const EACH_HOUR = 12
/** And from everybody together: a busy stall hears of each customer, and somebody with fifty addresses isn't heard long. */
const ALL_HOUR = 60
/** After that it takes so many times the most that was told, so specks can't hide a real payment behind them. */
const REAL = 10n
/** Times one site can make a phone buzz in an hour. Whoever is using it sees what it asks in the open wallet. */
const SITE_HOUR = 30
/** Between two looks at the loans, and how many at once. */
const LOOK = 5 * MINUTE
const AT_ONCE = 5
/** Loans we look at in one round. */
const LOANS = 2_000

/** A coin's smallest part, times this many, is worth telling. Less is dust from someone who wants to be noticed. */
const LEAST = 100_000n
/** Anybody can make a coin with any name, so only those that are ours or that somebody chose to list are announced. */
const isKnown = (network: NetworkId, coin: string) =>
  FIRST_COINS[network].includes(coin) || isListed(network, coin)
/** Only from a person's own address. A swap, a pool and a change pay out too, and that isn't news to whoever did it. */
const isPerson = (from: string) => from.startsWith('G')

type More = Pick<Message, 'opens' | 'hash' | 'about' | 'good'>
/** How often somebody was told in this hour, and the most that came of each coin. */
interface Told {
  times: number
  most: Record<string, bigint>
}

export class Messages {
  private readonly by: Partial<Record<PhoneKind, Send>>
  private readonly told = new Map<string, Told>()
  constructor(by = senders()) {
    this.by = by
    setInterval(() => this.told.clear(), 60 * MINUTE).unref()
    setInterval(() => wants.tidy(), DAY).unref()
  }

  /** Which kinds of phone we can reach. */
  get kinds(): PhoneKind[] {
    return (['ios', 'android'] as const).filter((k) => this.by[k])
  }

  want(p: { token: string; kind: PhoneKind; language: Language }, all: Wanted[]) {
    return wants.save(p, all)
  }
  knows = (token: string) => wants.knows(token)
  owners = (network: NetworkId) => wants.owners(network)

  /** What an open wallet hears, for the ones that are closed. An open one shows it by itself and stays quiet. */
  hear(m: Live) {
    if (m.type === 'received') {
      if (!isPerson(m.from) || BigInt(m.units) < LEAST || !isKnown(m.network, m.coin)) return
      const code = m.coin === 'native' ? 'XLM' : (m.coin.split(':')[0] ?? '')
      const news: News = { what: 'came', amount: fromUnits(BigInt(m.units)), code, from: short(m.from) }
      // Two coins can come in one payment.
      const about = `${m.hash.slice(0, 40)} ${code}`
      if (!wants.of({ network: m.network, about: m.owner }).length || !this.isNews(m)) return
      this.quietly(this.tell(m, news, { opens: 'activity', hash: m.hash, about, good: DAY }))
    }
    if (m.type === 'across' && m.coming.state === 'here') {
      const { units, came = units, from, id } = m.coming
      // Circle counts in millionths, and Stellar in tenths of that.
      const amount = fromUnits(BigInt(came) * 10n)
      const news: News = { what: 'came', amount, code: 'USDC', from: OTHERS[from].name }
      this.quietly(this.tell(m, news, { opens: 'activity', about: id, good: DAY }))
    }
  }
  /** Not the thirteenth speck of an hour. A payment that's clearly more than all of those still is. */
  private isNews({ network, owner, from, coin, units }: Extract<Live, { type: 'received' }>) {
    const is = BigInt(units)
    const all = [
      { name: `${network} ${owner} ${from}`, often: EACH_HOUR },
      { name: `${network} ${owner}`, often: ALL_HOUR },
    ].map((x) => ({ ...x, ...(this.told.get(x.name) ?? { times: 0, most: {} as Told['most'] }) }))
    if (all.some(({ times, often, most }) => times >= often && is < (most[coin] ?? 0n) * REAL)) return false
    for (const { name, times, most } of all) {
      const was = most[coin] ?? 0n
      this.told.set(name, { times: times + 1, most: { ...most, [coin]: is > was ? is : was } })
    }
    return true
  }
  /** Nobody waits for these. One that breaks may not take the server down with it. */
  private quietly(work: Promise<unknown>) {
    work.catch((e) => log('untold', { why: String(e).slice(0, 200) }))
  }
  /**
   * Only for phones that know the site's number. An address is public, and which sites its owner uses isn't. `left`:
   * milliseconds the site still waits for an answer.
   */
  asks(p: { network: NetworkId; owner: string; site: string; name: string; left: number }) {
    const name = `${p.network} ${p.site}`
    const { times } = this.told.get(name) ?? { times: 0 }
    if (times >= SITE_HOUR) return
    this.told.set(name, { times: times + 1, most: {} })
    const news: News = { what: 'site', name: p.name }
    this.quietly(this.tell({ ...p, owner: p.site }, news, { opens: 'site', about: 'site', good: p.left }))
  }

  /** Whether at least one phone has it now. `owner`: the address it's about, or the number of the site. */
  private async tell(to: { network: NetworkId; owner: string }, news: News, m: More) {
    const { network, owner: about } = to
    const phones = wants.of({ network, about })
    if (!phones.length) return false
    const how = await Promise.all(
      phones.map(({ mark, ...p }) =>
        // The second about the same loan or site takes the first one's place, and never somebody else's.
        this.send(p, news, { ...m, mark, about: news.what === 'came' ? m.about : `${m.about} ${mark}` }),
      ),
    )
    const ok = how.filter((x) => x === 'ok').length
    log('told', { network, what: news.what, ok, of: how.length })
    return ok > 0
  }
  private async send(to: Phone, news: News, m: Omit<Message, keyof ReturnType<typeof saying>>) {
    const how = (await this.by[to.kind]?.(to, { ...m, ...saying(to.language, news) })) ?? 'failed'
    if (how === 'gone') wants.forget(to.token)
    return how
  }

  /** Looks after the loans of everyone who wants to hear, on one network. */
  watch(network: NetworkId, stellar: Stellar, guardsOf: (owner: string) => string[], every = LOOK) {
    if (!this.kinds.length) return
    let turning = false
    let next = 0
    const round = async () => {
      if (turning) return
      turning = true
      try {
        // Anybody can have us listen to any address. Only one with a guard can have a loan.
        const all = [...wants.owners(network)].filter((o) => guardsOf(o).length)
        const round = turn(all, next)
        next = round.next
        for (let i = 0; i < round.now.length; i += AT_ONCE)
          await Promise.all(
            round.now
              .slice(i, i + AT_ONCE)
              .map((owner) => this.look(network, stellar, owner, guardsOf(owner))),
          )
      } catch (e) {
        log('loans-unread', { network, why: String(e).slice(0, 200) })
      } finally {
        turning = false
      }
    }
    setInterval(() => void round(), every).unref()
  }
  private async look(network: NetworkId, stellar: Stellar, owner: string, guards: string[]) {
    const { borrows } = LEND[network]
    /** Undefined while it can't be read, which says nothing about the loan. */
    const close = await Promise.all(
      guards.map(async (guard) => {
        const pool = await readPool(NETWORKS[network], guard).catch(() => undefined)
        if (!pool) return undefined
        if (!hasLoan(pool)) return false
        const prices = await poolPrices(stellar, pool.oracle, ['native', borrows]).catch(() => undefined)
        const sides = sidesOf(pool, borrows, prices)
        return sides && isClose(loanOf(pool, borrows), sides)
      }),
    )
    if (close.includes(true)) {
      if (warned.is(network, owner)) return
      // One that didn't get there is sent again at the next look.
      if (await this.tell({ network, owner }, { what: 'loan' }, { opens: 'earn', about: 'loan', good: DAY }))
        warned.set(network, owner)
    } else if (!close.includes(undefined)) {
      // Safe again or paid back, so the next time starts anew.
      warned.over(network, owner)
    }
  }
}

/** Whose loans are looked at now, when there are more than one round takes. Everybody's turn comes. */
export function turn(all: string[], from: number, most = LOANS) {
  const start = from < all.length ? from : 0
  const now = all.slice(start, start + most)
  return { now, next: start + now.length }
}

/** What an app says about itself, and what it wants to hear about. Nothing in it is believed further than that. */
export function phoneFrom(p: {
  token?: unknown
  kind?: unknown
  language?: unknown
  addresses?: unknown
  sites?: unknown
}) {
  const { token, kind, language } = p
  if (kind !== 'ios' && kind !== 'android') return undefined
  // Apple's are in hexadecimal, and Google's in letters of its own.
  const looks = kind === 'ios' ? /^[0-9a-f]{64,200}$/i : /^[\w:-]{20,400}$/
  if (typeof token !== 'string' || !looks.test(token)) return undefined
  const all = (list: unknown, most: number, is: (id: string) => boolean): Wanted[] =>
    (Array.isArray(list) ? list : []).slice(0, most).flatMap((x) => {
      const { network, id, mark } = (x ?? {}) as { network?: NetworkId; id?: unknown; mark?: unknown }
      const known = network && Object.hasOwn(NETWORKS, network)
      if (!known || typeof mark !== 'string' || !/^[0-9a-f]{32}$/.test(mark)) return []
      return typeof id === 'string' && is(id) ? [{ network, about: id, mark }] : []
    })
  const phone = {
    token,
    kind: kind as PhoneKind,
    language: isLanguage(language) ? language : ('en' as const),
  }
  return {
    phone,
    wants: [
      ...all(p.addresses, ADDRESSES, isAddress),
      ...all(p.sites, SITES, (id) => /^[0-9a-f]{32}$/.test(id)),
    ],
  }
}
