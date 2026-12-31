/**
 * Which phones want to hear about which addresses, and which sites. It's a file of its own: a phone's number for messages beside the
 * addresses on it says more about somebody than anything else we keep, so it's easy to look after and to throw away.
 */
import { DatabaseSync } from 'node:sqlite'
import { isAddress } from '@stillmine/core/address'
import type { Alert, Waits, Went } from '@stillmine/core/alerts'
import type { NetworkId } from '@stillmine/core/config'
import type { Language } from '@stillmine/core/say'
import type { PhoneKind } from '@stillmine/core/server'
import { FILE } from '../settings.ts'

export interface Phone {
  token: string
  kind: PhoneKind
  language: Language
}

/** An address, which anybody may listen to because all of it is public. Or a site, by the number only its wallet knows. */
export interface About {
  network: NetworkId
  about: string
}
/** `mark`: what the phone calls it. A message carries only that, and nobody on its way can tell what it stands for. */
export interface Wanted extends About {
  mark: string
  /** Of an address: only these kinds of news. Missing: all of them. */
  only?: Of[]
}
/** What there is to tell about an address: money that came, a loan that's close to being sold, a round it was in, and a long or short. */
export const KINDS = ['money', 'loan', 'round', 'trade'] as const
export type Of = (typeof KINDS)[number]

const DAY = 86_400_000
/** The app says it again every time it's opened. One that hasn't for this long is gone. */
const KEPT = 60 * DAY
/** Rows. Real people have a few each, so past this somebody is only filling it up. */
const MOST = 500_000

const db = new DatabaseSync(FILE === ':memory:' ? FILE : FILE.replace(/(\.\w+)?$/, '-messages$1'))
db.exec(`
  pragma journal_mode = wal;
  pragma busy_timeout = 5000;
  pragma secure_delete = on;
  pragma foreign_keys = on;
  pragma max_page_count = 100000;
  -- What it's about: an address, or the number of a site.
  create table if not exists hears (
    network text not null, about text not null, token text not null, kind text not null, language text not null,
    mark text not null, at integer not null, what text, primary key (network, about, token)
  );
  create index if not exists hearsby on hears (token);
  create table if not exists warned (
    network text not null, owner text not null, at integer not null, level integer not null default 1,
    primary key (network, owner)
  );
  create table if not exists place (network text primary key, block integer not null);
  create table if not exists own (name text primary key, said text not null);
  -- One that waits for prices: chance it made up itself, and where a message to it goes, if anywhere.
  create table if not exists bell (
    device text primary key, token text, kind text, language text not null, at integer not null
  );
  create index if not exists bellby on bell (token);
  -- One of its prices, in dollars and as they typed it. It stays a while after it went off, so it can't go off twice.
  create table if not exists alert (
    device text not null references bell on delete cascade, id text not null, coin text not null, name text not null,
    up integer not null, usd real not null, said real not null, money text not null,
    went integer, was real, told integer, primary key (device, id)
  );
  create index if not exists alertsleft on alert (coin) where went is null;
`)
// A file made before a phone could choose.
if (!db.prepare("select 1 from pragma_table_info('hears') where name = 'what'").get())
  db.exec('alter table hears add column what text')
// And one made before there was a second word about a loan.
if (!db.prepare("select 1 from pragma_table_info('warned') where name = 'level'").get())
  db.exec('alter table warned add column level integer not null default 1')
const put = db.prepare('insert or replace into hears values (?, ?, ?, ?, ?, ?, ?, ?)')
const forget = db.prepare('delete from hears where token = ?')
const known = db.prepare('select 1 from hears where token = ? limit 1')
const old = db.prepare('delete from hears where at < ?')
const many = db.prepare('select count(*) as n from hears')
const of = db.prepare(
  'select token, kind, language, mark from hears where network = ? and about = ? and (what is null or instr(what, ?))',
)
const owners = db.prepare("select distinct about from hears where network = ? and about glob '[GC]*'")
const isWarned = db.prepare('select level from warned where network = ? and owner = ?')
const warn = db.prepare('insert or replace into warned values (?, ?, ?, ?)')
const calm = db.prepare('delete from warned where network = ? and owner = ?')
/** Nobody listens to that address anymore, so nothing about it stays here either. */
const unheard = db.prepare(
  'delete from warned where not exists (select 1 from hears h where h.network = warned.network and h.about = warned.owner)',
)

/** Everyone whose money we listen for, kept at hand: it's asked for with every block. */
const heard = new Map<NetworkId, Set<string>>()

export const wants = {
  /** A phone that's here already. It may always say again what it wants, however many others there are. */
  knows: (token: string) => !!known.get(token),
  /** Takes the place of whatever this phone wanted before. Nothing at all: it doesn't want to hear anymore. */
  save(p: Phone, all: Wanted[]): boolean {
    if (all.length && !this.knows(p.token) && Number(many.get()?.n) + all.length > MOST) return false
    db.exec('begin')
    try {
      forget.run(p.token)
      const now = Date.now()
      for (const { network, about, mark, only } of all)
        put.run(network, about, p.token, p.kind, p.language, mark, now, only?.join(' ') ?? null)
      db.exec('commit')
    } catch (e) {
      if (db.isTransaction) db.exec('rollback')
      throw e
    }
    if (!all.length) unheard.run()
    heard.clear()
    return true
  },
  forget(token: string) {
    forget.run(token)
    mute.run(token)
    unheard.run()
    heard.clear()
  },
  /** Who hears about it. `news`: what kind it is, when it's about an address. */
  of: ({ network, about }: About, news?: Of) =>
    of.all(network, about, news ?? '') as unknown as (Phone & { mark: string })[],
  owners(network: NetworkId): ReadonlySet<string> {
    const known = heard.get(network)
    if (known) return known
    // One that can't be read would keep us from hearing about any of the others.
    const all = new Set(
      owners
        .all(network)
        .map((r) => String(r.about))
        .filter(isAddress),
    )
    heard.set(network, all)
    return all
  },
  tidy() {
    old.run(Date.now() - KEPT)
    oldBells.run(Date.now() - KEPT)
    unheard.run()
    heard.clear()
  },
}
/** Told once that a loan is close and once that it's very close, and again only after it had been safe in between. */
export const warned = {
  level: (network: NetworkId, owner: string) => Number(isWarned.get(network, owner)?.level ?? 0),
  set: (network: NetworkId, owner: string, level: number) => void warn.run(network, owner, Date.now(), level),
  over: (network: NetworkId, owner: string) => void calm.run(network, owner),
}
/** How far we've heard on each network, so what came while our server started over is still told. */
const place = db.prepare('select block from place where network = ?')
const move = db.prepare('insert or replace into place values (?, ?)')
export const heardTo = {
  of: (network: NetworkId) => Number(place.get(network)?.block ?? 0),
  set: (network: NetworkId, block: number) => void move.run(network, block),
}

/** A key of our own, made the first time it's asked for. */
const own = db.prepare('select said from own where name = ?')
const keep = db.prepare('insert or ignore into own values (?, ?)')
export function ownKey(name: string, make: () => string): string {
  const has = own.get(name)
  if (has) return String(has.said)
  keep.run(name, make())
  return String(own.get(name)?.said)
}

const bellAt = db.prepare('select 1 from bell where device = ?')
const setBell = db.prepare(`insert into bell values (:device, :token, :kind, :language, :at)
  on conflict (device) do update set token = :token, kind = :kind, language = :language, at = :at`)
const noBell = db.prepare('delete from bell where device = ?')
const mute = db.prepare('update bell set token = null, kind = null where token = ?')
const oldBells = db.prepare('delete from bell where at < ?')
const manyBells = db.prepare('select count(*) as n from bell')
const has = db.prepare('select id, went, was, told from alert where device = ?')
const drop = db.prepare('delete from alert where device = ? and id = ?')
/** One that went off already stays as it was: whoever sends it again hasn't heard yet. */
const add = db.prepare(`insert into alert values (?, ?, ?, ?, ?, ?, ?, ?, null, null, null)
  on conflict (device, id) do update set coin = excluded.coin, name = excluded.name, up = excluded.up,
    usd = excluded.usd, said = excluded.said, money = excluded.money where went is null`)
const waitsFor = db.prepare('select distinct coin from alert where went is null')
/** Marked before anybody is told: a message that comes twice is worse than one that a server starting over lost. */
const ring = db.prepare(`update alert set went = :now, was = :usd where coin = :coin and went is null
  and case up when 1 then usd <= :usd else usd >= :usd end returning *`)
const bellOf = db.prepare('select token, kind, language from bell where device = ?')
const heardIt = db.prepare('update alert set told = 1 where device = ? and id = ?')
/** Devices. Real ones set a few prices each, so past this somebody is only filling it up. */
const BELLS = 200_000

/** One that has just gone off, and where to say so. */
export interface Rang extends Pick<Alert, 'id' | 'coin' | 'name' | 'said' | 'in'> {
  device: string
  usd: number
  to?: Phone
}
export const bells = {
  knows: (device: string) => !!bellAt.get(device),
  /** Takes the place of all it waited for, and says which have gone off. `undefined`: there's no room for another device. */
  save({ device, language, all, to }: Waits): Record<string, Went> | undefined {
    if (!this.knows(device) && (!all.length || Number(manyBells.get()?.n) >= BELLS))
      return all.length ? undefined : {}
    const went: Record<string, Went> = {}
    db.exec('begin')
    try {
      setBell.run({ device, language, token: to?.token ?? null, kind: to?.kind ?? null, at: Date.now() })
      const ids = new Set(all.map((a) => a.id))
      let left = 0
      for (const r of has.all(device)) {
        const id = String(r.id)
        if (!ids.has(id)) drop.run(device, id)
        else if (r.went)
          went[id] = { at: Number(r.went), usd: Number(r.was), ...(r.told ? { told: true as const } : {}) }
        if (ids.has(id)) left++
      }
      for (const a of all)
        if (!went[a.id]) add.run(device, a.id, a.coin, a.name, a.up ? 1 : 0, a.usd, a.said, a.in)
      // Nothing left to wait for, so nothing about that device stays here.
      if (!all.length && !left) noBell.run(device)
      db.exec('commit')
    } catch (e) {
      if (db.isTransaction) db.exec('rollback')
      throw e
    }
    return went
  },
  coins: () => waitsFor.all().map((r) => String(r.coin)),
  /** Every one that goes off at this price. Each is only ever given once. */
  ring(coin: string, usd: number): Rang[] {
    return ring.all({ coin, usd, now: Date.now() }).map((r) => {
      const b = bellOf.get(String(r.device)) as { token?: string; kind?: PhoneKind; language: Language }
      return {
        ...{ device: String(r.device), id: String(r.id), coin, name: String(r.name), usd },
        ...{ said: Number(r.said), in: r.money as Alert['in'] },
        ...(b?.token && b.kind && { to: { token: b.token, kind: b.kind, language: b.language } }),
      }
    })
  },
  heard: ({ device, id }: Pick<Rang, 'device' | 'id'>) => void heardIt.run(device, id),
}
