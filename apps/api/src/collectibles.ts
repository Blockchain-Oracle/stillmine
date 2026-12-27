/**
 * Who has which collectibles. Stellar's log is the only place that says, and it forgets after a week, so what we read
 * is written down for good: for whoever asks, and every few days for everyone with a wallet here. What's shown is
 * asked again from the collection itself, since what we wrote down may have moved.
 */
import { type FeeBumpTransaction, type Transaction, TransactionBuilder } from '@stellar/stellar-sdk'
import { accountOf } from '@stillmine/core/address'
import { type Moved, movedIn } from '@stillmine/core/bring'
import {
  allIn,
  block,
  collectionName,
  type Handed,
  handed,
  idsFor,
  linkOf,
  numberIn,
  ownerOf,
  type Stellar,
} from '@stillmine/core/chain'
import { type NetworkId, TIME } from '@stillmine/core/config'
import type { Collectible, Collectibles, Trait } from '@stillmine/core/read/collectibles'
import type { History } from '@stillmine/core/read/home'
import type { Row } from '@stillmine/core/read/rows'
import { giftIn } from './carry/allowed.ts'
import { gate, gates } from './limits.ts'
import { log } from './log.ts'
import { fromAnywhere, pictureType } from './outside.ts'
import { pictures } from './public.ts'
import { type About, items, jobs, type Move, wallets } from './store.ts'

const [MINUTE, HOUR, DAY] = [60_000, 3_600_000, 86_400_000]
const blocks = (ms: number) => Math.round(ms / TIME.block)
const WEEK = blocks(7 * DAY) - 200
/** What's read again while someone looks, and how long the first answer waits for it. */
const FRESH = 15_000
const PATIENCE = 2_500
/** Somebody could send a million of them to one address, so what nobody asked for is counted: each collection, and all. */
const MOST_A_DAY = 1_000
const MOST_SHOWN = 200
const MOST_STRANGE = 100
/** One collection can't push the others off the list. */
const MOST_OF_ONE = 20
/** Collections whose first one gets in on a day that's already full. */
const MOST_FIRST = 300
const MOST_BY_HAND = 500
/** Shown before they're added. */
const MOST_LOOKED = 12
/** Transactions looked up for who sent them, in one stretch of the log. */
const LOOKUPS = 40
const AT_ONCE = 6
const CARD = 400_000
/** What we keep of a picture: a link, or the drawing itself when it's written inside. */
const LINK = 2_000
const DRAWING = 40_000
const MOST_TRAITS = 12
/** Approved by them, up to this long before it landed. */
const SOON = 10 * MINUTE
/**
 * Questions to Stellar and strangers' servers about what things are: so many for one wallet, and for everyone. Whose
 * collections answer slowly on purpose waits for those alone.
 */
const [apart, together] = [gates(4), gate(32)]
const few = <T>(owner: string, work: () => Promise<T>) => apart(owner, () => together(work))
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

async function each<T, U>(list: T[], f: (t: T) => Promise<U>): Promise<U[]> {
  const out: U[] = []
  let at = 0
  const worker = async () => {
    for (let i = at++; i < list.length; i = at++) out[i] = await f(list[i] as T)
  }
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, list.length) }, worker))
  return out
}

export class Collected {
  private readonly network: NetworkId
  private readonly stellar: Stellar
  private readonly reading = new Map<string, Promise<unknown>>()
  private readonly read = new Map<string, number>()
  private readonly owners = new Map<string, { at: number; block: number; who?: string }>()
  private readonly asking = new Map<string, Promise<About>>()
  private readonly guardOf: (guard: string) => Promise<{ owner?: string } | undefined>
  constructor(stellar: Stellar, guardOf: (guard: string) => Promise<{ owner?: string } | undefined>) {
    this.stellar = stellar
    this.network = stellar.network.id
    this.guardOf = guardOf
  }

  /** Whether that address has a wallet here. `guard`: one that says so. Stellar tells us if it's true, once. */
  async meet(owner: string, guard?: string): Promise<boolean> {
    const known = wallets.guardsOf(this.network, owner)
    if (!guard || known.includes(guard)) return known.length > 0
    return (await this.guardOf(guard))?.owner === owner || known.length > 0
  }

  /** Somebody is looking at this wallet. Read what's new behind their back, so the next answer has it. */
  touch(owner: string) {
    if (wallets.guardsOf(this.network, owner).length) void this.look(owner)
  }
  /** One of theirs just moved, by us. Read again at once, and once more: the log runs a block behind. */
  async moved(owner: string) {
    for (let i = 0; i < 3; i++) {
      await this.reading.get(owner)
      this.read.delete(owner)
      await this.look(owner)
      await wait(2_000)
    }
  }

  /** Reads what's new for this address and its guards. One at a time for each. */
  private look(owner: string): Promise<unknown> {
    const before = this.reading.get(owner)
    if (before) return before
    if (Date.now() - (this.read.get(owner) ?? 0) < FRESH) return Promise.resolve()
    const work = this.scan(owner)
      .then(() => this.read.set(owner, Date.now()))
      .catch((e) => log('collectibles-unread', { network: this.network, why: String(e).slice(0, 200) }))
      .finally(() => this.reading.delete(owner))
    this.reading.set(owner, work)
    if (this.read.size > 5_000) this.read.delete(this.read.keys().next().value as string)
    return work
  }

  private async scan(owner: string) {
    const newest = await block(this.stellar)
    const last = items.last(this.network, owner)
    const from = Math.max(newest - WEEK, last ? last + 1 : 0)
    if (from > newest) return
    const who = [owner, ...wallets.guardsOf(this.network, owner)].slice(0, 5)
    const kept: Promise<void>[] = []
    const whole = await handed(this.stellar, {
      ...{ who, from, to: newest },
      tell: (found) => void kept.push(this.keep(owner, found)),
    })
    // One that couldn't be looked up is read again next time.
    await Promise.all(kept)
    if (whole) items.saw(this.network, owner, newest)
  }

  private async keep(owner: string, found: Handed[]) {
    const all = await this.weigh(owner, found)
    // Their own always count. Only what others do can be too much.
    const lately = items.lately(this.network, owner, Date.now() - DAY)
    let room = MOST_A_DAY - [...lately.values()].reduce((a, n) => a + n, 0)
    // One they have something from, or sent from, isn't pushed out by however many others there are.
    const known = items.chosen(this.network, owner)
    const strange = all.filter((h) => {
      const n = lately.get(h.collection) ?? 0
      const theirs = known.has(h.collection)
      // When the day is full, the first one from a new collection still gets in, or a crowd could hide a real gift.
      const first = n === 0 && lately.size < MOST_FIRST
      if (h.sure || n >= MOST_OF_ONE || (room <= 0 && !theirs && !first)) return false
      lately.set(h.collection, n + 1)
      if (!theirs) room--
      return true
    })
    items.save(this.network, owner, [...all.filter((h) => h.sure), ...strange])
  }

  /**
   * Anyone's collection can announce that this wallet sent something, to whoever it likes. So each is only believed
   * if the wallet approved exactly that, or the transaction was its own.
   */
  private async weigh(owner: string, found: Handed[]): Promise<Move[]> {
    if (!found.length) return []
    const times = found.map((h) => h.at)
    const calls = jobs.sent(this.network, owner, Math.min(...times) - SOON, Math.max(...times) + MINUTE)
    const gifts = calls.flatMap((c) => giftIn(c) ?? [])
    const given = (h: Handed) =>
      gifts.some((g) => g.collection === h.collection && g.id === h.id && g.to === h.to)
    const left = [...new Set(found.filter((h) => !given(h)).map((h) => h.hash))].slice(0, LOOKUPS)
    const own = new Map(await each(left, async (h) => [h, await this.signed(owner, h)] as const))
    return found.map((h) => {
      const t = own.get(h.hash)
      // What leaves has to be in what they signed. What comes only has to come in a transaction of their own.
      const sure =
        h.from === owner
          ? t?.some((m) => m.item === h.id && m.contract === h.collection && m.to === h.to)
          : !!t
      return { ...h, sure: given(h) || !!sure }
    })
  }
  /** What this address agreed to hand over in a transaction it sent itself. Nothing if it was somebody else's. */
  private async signed(owner: string, hash: string): Promise<Moved[] | undefined> {
    // One of ours says exactly what they approved, and that's been looked at. The rest of it is the collection's word.
    if (jobs.whose(this.network, hash)) return undefined
    const t = await few(owner, () => this.stellar.ask((s) => s.getTransaction(hash)))
    if (!('envelopeXdr' in t)) return undefined
    const envelope = t.envelopeXdr.toXdr('base64')
    const sent = TransactionBuilder.fromXdr(envelope, this.stellar.network.passphrase)
    const { source, operations } = (sent as FeeBumpTransaction).innerTransaction ?? (sent as Transaction)
    return accountOf(operations[0]?.source ?? source) === owner ? movedIn(envelope, owner) : undefined
  }

  /** Everything they have. What we already know comes at once, and says if there may be more. */
  async list(owner: string): Promise<Collectibles> {
    const work = this.look(owner)
    await Promise.race([work, wait(PATIENCE)])
    const guards = wallets.guardsOf(this.network, owner)
    const theirs = [owner, ...guards]
    const { asked } = items.had(this.network, owner, theirs)
    const all = items.held(this.network, owner, theirs)
    const wanted = all.filter((h) => asked.has(items.nameOf(h)))
    const of = new Map<string, number>()
    const strange = all.filter((h) => {
      if (asked.has(items.nameOf(h))) return false
      const n = of.get(h.collection) ?? 0
      of.set(h.collection, n + 1)
      return n < MOST_OF_ONE
    })
    const shown = [...wanted.slice(0, MOST_SHOWN), ...strange.slice(0, MOST_STRANGE)]
    const found = await each(shown, async (h): Promise<Collectible[]> => {
      const has = await this.ownerNow(owner, h)
      if (has !== owner && !guards.includes(has ?? '')) return []
      const wants = asked.has(items.nameOf(h))
      return [
        {
          ...(await this.described(owner, h)),
          // One they typed in has no day: it came before we were watching.
          ...(h.at && { at: h.at }),
          ...(wants && { asked: true }),
          ...(wants && h.from && !theirs.includes(h.from) && { who: h.from }),
          ...(has !== owner && { held: 'guard' as const }),
        },
      ]
    })
    return { items: found.flat(), ...(this.reading.has(owner) && { looking: true }) }
  }

  private async described(owner: string, h: Pick<Handed, 'collection' | 'id'>): Promise<Collectible> {
    const { collection, id } = h
    const a = await this.about(owner, collection, id)
    return {
      ...{ collection, id, number: numberIn(id) },
      ...(a.name && { name: a.name }),
      ...(a.collection && { from: a.collection }),
      ...(a.about && { about: a.about }),
      ...(a.picture && { picture: true }),
      ...(a.traits && { traits: a.traits }),
      ...(a.site && { site: a.site }),
    }
  }

  /** The collection's own word, asked again after a while, or as soon as it moved. */
  private async ownerNow(me: string, h: Pick<Handed, 'collection' | 'id' | 'block'>) {
    const name = `${h.collection} ${h.id}`
    const before = this.owners.get(name)
    if (before && before.block === h.block && Date.now() - before.at < 5 * MINUTE) return before.who
    const who = await few(me, () => ownerOf(this.stellar, me, h)).catch(() => before?.who)
    this.owners.set(name, { at: Date.now(), block: h.block, ...(who && { who }) })
    if (this.owners.size > 20_000) this.owners.delete(this.owners.keys().next().value as string)
    return who
  }

  /** What it says it is. Asked once a day, since most never change. */
  private async about(me: string, collection: string, id: string): Promise<About> {
    const before = items.about(this.network, collection, id)
    if (before && Date.now() - before.at < (before.done ? DAY : 10 * MINUTE)) return before
    const name = `${collection} ${id}`
    const work =
      this.asking.get(name) ??
      few(me, () => this.askAbout(me, collection, id, before)).finally(() => this.asking.delete(name))
    this.asking.set(name, work)
    return work
  }
  private async askAbout(me: string, collection: string, id: string, before?: About): Promise<About> {
    const [link, called] = await Promise.all([
      linkOf(this.stellar, me, { collection, id }).catch(() => undefined),
      collectionName(this.stellar, me, collection).catch(() => undefined),
    ])
    const card = link ? await readCard(link).catch(() => undefined) : {}
    const a: About = {
      ...{ at: Date.now(), done: !!card },
      ...(called && { collection: short(called, 60) }),
      ...(card ??
        (({ name, about, picture, traits, site }) => ({ name, about, picture, traits, site }))(
          before ?? ({} as Partial<About>),
        )),
    }
    items.describe(this.network, collection, id, a)
    return a
  }

  /** Only of something we know. Anybody can make up a name, and each one would be remembered for a while. */
  async picture(collection: string, id: string) {
    const link = items.about(this.network, collection, id)?.picture
    if (!link) throw new Error('No picture')
    const name = `item ${this.network} ${collection} ${id} ${link?.slice(0, 80)}`
    return pictures.get(name, async () => link, collection)
  }

  /**
   * One somebody types in, for what came before we were watching, or decides to keep. Without a number, everything
   * the collection says is theirs. Only what's really theirs is written down, and nothing is while they `look`.
   */
  async find(
    owner: string,
    collection: string,
    { number: typed, look }: { number?: string | undefined; look?: boolean | undefined } = {},
  ): Promise<{ found: number; items?: Collectible[] }> {
    const guards = wallets.guardsOf(this.network, owner)
    const theirs = [owner, ...guards]
    const ids = typed
      ? idsFor(typed)
      : (
          await Promise.all(theirs.map((w) => allIn(this.stellar, { owner: w, as: owner }, collection, 50)))
        ).flat()
    const found = await each(ids, async (id) => {
      const has = await few(owner, () => ownerOf(this.stellar, owner, { collection, id })).catch(
        () => undefined,
      )
      const by = { hash: '', block: 0, at: 0, sure: false }
      return has && theirs.includes(has) ? [{ collection, id, to: has, ...by }] : []
    })
    if (look) {
      const seen = found.flat().slice(0, MOST_LOOKED)
      return { found: found.flat().length, items: await each(seen, (h) => this.described(owner, h)) }
    }
    if (items.byHand(this.network, owner) < MOST_BY_HAND) items.save(this.network, owner, found.flat())
    return { found: found.flat().length }
  }

  /** Puts them where they belong between the payments. Stellar's own history leaves out what a guard sends. */
  history(h: History, owner: string, before?: string): History {
    if (!before) this.touch(owner)
    const newest = before ? blockOf(before) : Number.MAX_SAFE_INTEGER
    const oldest = h.more ? blockOf(h.more) : 0
    const theirs = [owner, ...wallets.guardsOf(this.network, owner)]
    const moves = items.between(this.network, owner, oldest, newest)
    const { ever, asked } = items.had(this.network, owner, theirs)
    const rows = moves.flatMap((m): Row[] => {
      const out = theirs.includes(m.from ?? '')
      if (out && theirs.includes(m.to)) return []
      const [name, wanted] = [items.nameOf(m), asked.has(items.nameOf(m))]
      // Somebody else moved it: a sale, or a permission from long ago. Or it never happened, if they never had it.
      const taken = out && !m.sure
      if (taken && !ever.has(name)) return []
      const a = wanted ? items.about(this.network, m.collection, m.id) : undefined
      const who = out ? m.to : m.from
      return [
        {
          id: `${BigInt(m.block) << 32n}-${m.collection.slice(1, 9)}${m.id}`,
          ...{ hash: m.hash, at: m.at, kind: taken ? 'left' : out ? 'sent' : 'received' },
          item: {
            ...{ collection: m.collection, id: m.id, number: numberIn(m.id) },
            ...(a?.name && { name: a.name }),
            ...(!wanted && { strange: true }),
          },
          // An address only stands there if it's certain, or they kept the thing. People copy it to pay someone again.
          ...(who && !taken && wanted && { who }),
        },
      ]
    })
    if (!rows.length) return h
    const told = new Set(rows.map((r) => r.hash))
    // Their own transaction that made or moved one shows as "used an app". This says what it did.
    const rest = h.rows.filter((r) => !(r.kind === 'app' && told.has(r.hash)))
    return { ...h, rows: [...rest, ...rows].sort((a, b) => b.at - a.at) }
  }

  /** Everyone with a wallet here, before Stellar forgets. */
  start() {
    const turn = async () => {
      const newest = await block(this.stellar).catch(() => 0)
      if (newest)
        for (const owner of items.behind(this.network, newest - blocks(4 * DAY))) {
          await this.look(owner)
          await wait(500)
        }
    }
    void turn()
    setInterval(() => void turn(), HOUR).unref()
  }
}
const blockOf = (token: string) => Number(BigInt(token.split('-')[0] ?? 0) >> 32n)

const short = (t: string, most: number) => (t.length > most ? `${t.slice(0, most - 1)}…` : t)
const words = (v: unknown, most: number) =>
  typeof v === 'string' && v.trim() ? short(v.trim(), most) : undefined

/** The little file it points to. Some point straight at the picture. */
async function readCard(
  link: string,
): Promise<Pick<About, 'name' | 'about' | 'picture' | 'traits' | 'site'>> {
  const { body } = await fromAnywhere(link, CARD).catch(async (e) => {
    // Too large to be a card: maybe it's the picture itself.
    if (/too large|bytes/i.test(String(e))) return { body: undefined }
    throw e
  })
  const fits = (l: string) => l.length <= (l.startsWith('data:') ? DRAWING : LINK)
  if (!body || pictureType(body)) return fits(link) ? { picture: link } : {}
  const card = JSON.parse(body.toString('utf8')) as Record<string, unknown>
  const picture = [card.image, card.image_url, card.image_data].find((x) => typeof x === 'string') as string
  const [name, about] = [words(card.name, 80), words(card.description, 400)]
  const [traits, site] = [traitsIn(card.attributes ?? card.traits), siteIn(card.external_url)]
  return {
    ...(name && { name }),
    ...(about && { about }),
    ...(picture && fits(picture) && { picture }),
    ...(traits.length > 0 && { traits }),
    ...(site && { site }),
  }
}
/** A list of names and values, the way every shop for these has them. A bare word in it is a value too. */
function traitsIn(list: unknown): Trait[] {
  if (!Array.isArray(list)) return []
  return list.slice(0, MOST_TRAITS).flatMap((t: unknown): Trait[] => {
    const { trait_type, value } = (t && typeof t === 'object' ? t : { value: t }) as Record<string, unknown>
    const is = words(typeof value === 'number' ? String(value) : value, 40)
    const name = words(trait_type, 40)
    return is ? [{ is, ...(name && { name }) }] : []
  })
}
/** Only a plain page on the web. */
function siteIn(link: unknown): string | undefined {
  if (typeof link !== 'string' || link.length > LINK) return undefined
  const { protocol, username, href } = URL.canParse(link) ? new URL(link) : ({} as Partial<URL>)
  return protocol === 'https:' && !username ? href : undefined
}
