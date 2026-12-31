/**
 * Messages for somebody whose app is closed: money came, a loan is getting close to being sold, a round they were in is
 * over, a long or short closed by itself or is about to, a site is asking for something, or a price they asked for is there. Nothing else, ever. What they say is only what everybody can read on
 * Stellar or in the list of prices, or what a site calls itself.
 */
import { isAddress } from '@stillmine/core/address'
import { type Alert, MOST, nowIn, saidOf, type Waits } from '@stillmine/core/alerts'
import type { Stellar } from '@stillmine/core/chain'
import type { NetworkId } from '@stillmine/core/config'
import { EARN, FIRST_COINS, LEND, NETWORKS, OTHERS, ROUND, TRADE } from '@stillmine/core/config'
import { canFall, hasLoan, loanOf, poolPrices, readPool, sidesOf } from '@stillmine/core/earn'
import { fromUnits } from '@stillmine/core/money'
import { CURRENCIES, type Rates } from '@stillmine/core/prefs'
import { roundName } from '@stillmine/core/rounds/check'
import { isLanguage, LANGUAGES, type Language } from '@stillmine/core/say'
import type { PhoneKind } from '@stillmine/core/server'
import { wonBy } from '@stillmine/core/trade/ended'
import { short } from '@stillmine/core/words'
import type { Message as Live } from '../live.ts'
import { log } from '../log.ts'
import { isListed } from '../public.ts'
import type { Bettor, Heard } from '../rounds/table.ts'
import type { TradeNews } from '../trades/run.ts'
import type { Message, Send } from './send.ts'
import { senders } from './senders.ts'
import { bells, KINDS, type Phone, type Rang, type Wanted, wants, warned } from './store.ts'
import { browserFrom } from './web.ts'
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

type More = Pick<Message, 'opens' | 'hash' | 'round' | 'coin' | 'about' | 'good'>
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
    return (['ios', 'android', 'web'] as const).filter((k) => this.by[k])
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
      if (!wants.of({ network: m.network, about: m.owner }, 'money').length || !this.isNews(m)) return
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
  /** Their money was sent, or there was none left to send. An hour later there are other rounds to think of. */
  paid(network: NetworkId, h: Heard, who?: Bettor) {
    if (h.type !== 'paid' || !who || h.who === ROUND.house) return
    const by = BigInt(h.got) - who.up - who.down
    const how = h.went === 'back' || !by ? 'back' : by > 0n ? 'won' : 'lost'
    const units = how === 'back' ? BigInt(h.got) : by > 0n ? by : -by
    const round = roundName(h.round)
    const news: News = { what: 'round', how, went: h.went, name: ROUND.coins[h.round.coin].name, units }
    const more: More = { opens: 'round', round, about: round, good: 60 * MINUTE }
    this.quietly(this.tell({ network, owner: who.to }, news, more))
  }
  /** One closed by itself, or it's on its way there. The second word about the same one takes the place of the first. */
  trade(m: TradeNews) {
    const { on, long, id } = m.kind === 'ended' ? m.ended : m
    const name = TRADE.coins[on]
    const why = m.kind === 'ended' ? m.ended.why : undefined
    if (why === 'self') return
    const more: More = { opens: 'trade', coin: on, about: `trade ${on} ${id}`, good: DAY }
    if (m.kind === 'ended' && why) {
      const news: News = { what: 'ended', why, name, long, units: wonBy(m.ended) }
      this.quietly(this.tell(m, news, { ...more, hash: m.ended.hash }))
    } else if (m.kind === 'near') {
      const ends = Number(m.ends) / 1e7
      this.quietly(this.tell(m, { what: 'near', last: m.last, name, long, ends }, more))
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

  /** Holds every price somebody waits for against the list, each time there's a new one. */
  prices(usdOf: (coin: string) => number | undefined, rates: () => Rates | undefined) {
    for (const coin of bells.coins()) {
      const usd = usdOf(coin)
      if (!usd) continue
      const all = bells.ring(coin, usd)
      if (all.length) log('rang', { coin, of: all.length })
      this.quietly(this.ring(all, rates()))
    }
  }
  private async ring(all: Rang[], rates: Rates | undefined) {
    for (let i = 0; i < all.length; i += AT_ONCE)
      await Promise.all(
        all.slice(i, i + AT_ONCE).map(async ({ to, ...a }) => {
          if (!to) return
          const { as } = LANGUAGES[to.language]
          const news: News = {
            ...{ what: 'price', name: a.name },
            ...{ now: nowIn(a, a.usd, rates, as), said: saidOf(a, as) },
          }
          const how = await this.send(to, news, { opens: 'coin', coin: a.coin, about: a.id, good: DAY })
          if (how === 'ok') bells.heard(a)
        }),
      )
  }

  /** Whether at least one phone has it now. `owner`: the address it's about, or the number of the site. */
  private async tell(to: { network: NetworkId; owner: string }, news: News, m: More) {
    const { network, owner: about } = to
    const kind = kindOf(news.what)
    const phones = wants.of({ network, about }, kind)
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
    const falls = await Promise.all(
      guards.map(async (guard) => {
        const pool = await readPool(NETWORKS[network], guard).catch(() => undefined)
        if (!pool) return undefined
        if (!hasLoan(pool)) return 1
        const prices = await poolPrices(stellar, pool.oracle, ['native', borrows]).catch(() => undefined)
        const sides = sidesOf(pool, borrows, prices)
        return sides && canFall(loanOf(pool, borrows), sides)
      }),
    )
    const fall = Math.min(...falls.map((f) => f ?? 1))
    const level = fall < EARN.near ? 2 : fall < 1 - 1 / EARN.warns ? 1 : 0
    if (level) {
      if (warned.level(network, owner) >= level) return
      // One that didn't get there is sent again at the next look. The second takes the first one's place.
      const about = { opens: 'earn', about: 'loan', good: DAY } as const
      if (await this.tell({ network, owner }, { what: 'loan', fall }, about))
        warned.set(network, owner, level)
    } else if (!falls.includes(undefined)) {
      // Safe again or paid back, so the next time starts anew.
      warned.over(network, owner)
    }
  }
}

const kindOf = (what: News['what']) =>
  what === 'loan' || what === 'round' ? what : what === 'ended' || what === 'near' ? 'trade' : 'money'

/** Whose loans are looked at now, when there are more than one round takes. Everybody's turn comes. */
export function turn(all: string[], from: number, most = LOANS) {
  const start = from < all.length ? from : 0
  const now = all.slice(start, start + most)
  return { now, next: start + now.length }
}

/** Apple's numbers are in hexadecimal, Google's in letters of its own, and a browser gives an address with two keys. */
const LOOKS: Record<PhoneKind, (token: string) => boolean> = {
  ios: (t) => /^[0-9a-f]{64,200}$/i.test(t),
  android: (t) => /^[\w:-]{20,400}$/.test(t),
  web: (t) => !!browserFrom(t),
}
function tokenFrom(kind: unknown, token: unknown): Pick<Phone, 'kind' | 'token'> | undefined {
  if (typeof kind !== 'string' || !Object.hasOwn(LOOKS, kind) || typeof token !== 'string') return undefined
  return LOOKS[kind as PhoneKind](token) ? { kind: kind as PhoneKind, token } : undefined
}
/** What an app says about itself, and what it wants to hear about. Nothing in it is believed further than that. */
export function phoneFrom(p: {
  token?: unknown
  kind?: unknown
  language?: unknown
  addresses?: unknown
  sites?: unknown
}) {
  const to = tokenFrom(p.kind, p.token)
  if (!to) return undefined
  const all = (list: unknown, most: number, is: (id: string) => boolean): Wanted[] =>
    (Array.isArray(list) ? list : []).slice(0, most).flatMap((x) => {
      const { network, id, mark, only } = (x ?? {}) as { network?: NetworkId } & Record<string, unknown>
      const known = network && Object.hasOwn(NETWORKS, network)
      if (!known || typeof mark !== 'string' || !CHANCE.test(mark)) return []
      if (typeof id !== 'string' || !is(id)) return []
      const these = [only].flat()
      const kinds = KINDS.filter((k) => these.includes(k))
      return [{ network, about: id, mark, ...(kinds.length && { only: kinds }) }]
    })
  return {
    phone: { ...to, language: languageFrom(p.language) },
    wants: [...all(p.addresses, ADDRESSES, isAddress), ...all(p.sites, SITES, (id) => CHANCE.test(id))],
  }
}
/** Sixteen bytes, as an app writes them. */
const CHANCE = /^[0-9a-f]{32}$/
const languageFrom = (l: unknown): Language => (isLanguage(l) ? l : 'en')

/** Longer than any name on the list, and short enough for a locked screen. */
const NAME = 40
/** What a device waits for. A shape that isn't ours is refused whole, so it hears that and nothing is lost quietly. */
export function waitsFrom(p: Partial<Record<keyof Waits, unknown>>): Waits | undefined {
  const { device, all, to } = p
  if (typeof device !== 'string' || !CHANCE.test(device) || !Array.isArray(all) || all.length > MOST)
    return undefined
  const alerts = all.map(alertFrom)
  if (!alerts.every((a) => !!a) || new Set(alerts.map((a) => a.id)).size < alerts.length) return undefined
  const { kind, token } = (to ?? {}) as { kind?: unknown; token?: unknown }
  const where = tokenFrom(kind, token)
  if (to && !where) return undefined
  return { device, language: languageFrom(p.language), all: alerts, ...(where && { to: where }) }
}
function alertFrom(x: unknown): Alert | undefined {
  const { id, coin, name, up, usd, said, in: money } = (x ?? {}) as Partial<Record<keyof Alert, unknown>>
  const sum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0
  if (typeof id !== 'string' || !CHANCE.test(id) || typeof up !== 'boolean') return undefined
  if (typeof coin !== 'string' || !/^[\w:.-]{1,80}$/.test(coin) || !sum(usd) || !sum(said)) return undefined
  if (typeof name !== 'string' || !(CURRENCIES as readonly unknown[]).includes(money)) return undefined
  // Marks that can't be seen could turn the rest of the sentence round.
  const plain = name.replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').trim()
  if (!plain || plain.length > NAME) return undefined
  return { id, coin, name: plain, up, usd, said, in: money as Alert['in'] }
}
