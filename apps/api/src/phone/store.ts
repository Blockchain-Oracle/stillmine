/**
 * What the connections to phones need to outlive a restart. It's a file of its own, as whoever has it could ask those
 * wallets to sign something, until each one ends.
 */
import { DatabaseSync } from 'node:sqlite'
import type { NetworkId, Shows } from '@stillmine/core/config'
import type { Handed } from '@stillmine/core/make'
import type { Brought, SiteWho, ToSwitch, Work } from '@stillmine/core/server'
import { FILE } from '../settings.ts'

const db = new DatabaseSync(FILE === ':memory:' ? FILE : FILE.replace(/(\.\w+)?$/, '-phones$1'))
db.exec(`
  pragma journal_mode = wal;
  pragma busy_timeout = 5000;
  pragma secure_delete = on;
  pragma max_page_count = 50000;
  create table if not exists line (name text primary key, said text not null);
  create table if not exists phones (
    id text primary key, network text not null, topic text not null, address text not null, name text not null,
    app text, link text, visitor text not null, task text, work text, made integer not null,
    places text, brings text
  );
  create index if not exists bytopic on phones (topic);
  create table if not exists sites (
    id text primary key, network text not null, owner text not null, topic text not null, who text not null,
    visitor text not null, made integer not null
  );
  create index if not exists sitetopic on sites (topic);
  create table if not exists asks (
    site text not null, id integer not null, until integer not null, sends integer not null,
    visitor text not null, letters integer not null, envelope text not null, primary key (site, id)
  );
  create index if not exists askid on asks (id);
  create index if not exists askuntil on asks (until);
  create index if not exists askletters on asks (visitor, letters);
`)
// Files made before wallets for other networks could be connected.
if (!db.prepare("select 1 from pragma_table_info('phones') where name = 'places'").get())
  db.exec('alter table phones add column places text; alter table phones add column brings text')

/** What the library itself writes down, in the shape it asks for. */
const [get, put, drop, all] = [
  db.prepare('select said from line where name = ?'),
  db.prepare('insert or replace into line (name, said) values (?, ?)'),
  db.prepare('delete from line where name = ?'),
  db.prepare('select name, said from line'),
]
export const line = {
  getKeys: async () => all.all().map((r) => String(r.name)),
  getEntries: async <T>() =>
    all.all().map((r): [string, T] => [String(r.name), JSON.parse(String(r.said)) as T]),
  getItem: async <T>(name: string) => {
    const r = get.get(name)
    return r && (JSON.parse(String(r.said)) as T)
  },
  setItem: async <T>(name: string, said: T) => void put.run(name, JSON.stringify(said ?? null)),
  removeItem: async (name: string) => void drop.run(name),
}

/** What it was asked to do. */
export type Task = ToSwitch & { does: 'switch' | 'undo'; handed?: Handed }

export interface Connection {
  id: string
  network: NetworkId
  /** WalletConnect's own name for it. */
  topic: string
  address: string
  name: string
  /** Its number on the list, and what opens it. */
  app?: string
  link?: string
  visitor: string[]
  task?: Task
  work?: Work
  /** A wallet for other networks: which ones it can send from, and what it's asked for. */
  places?: Shows
  brings?: Brought
  made: number
}

const read = (r: Record<string, unknown> | undefined): Connection | undefined => {
  if (!r) return undefined
  const said = (v: unknown) => (v ? JSON.parse(String(v)) : undefined)
  return {
    ...(r as unknown as Connection),
    app: (r.app as string | null) ?? undefined,
    link: (r.link as string | null) ?? undefined,
    visitor: said(r.visitor),
    ...{ task: said(r.task), work: said(r.work), places: said(r.places), brings: said(r.brings) },
  }
}
const save = db.prepare(`insert or replace into phones
  (id, network, topic, address, name, app, link, visitor, task, work, places, brings, made)
  values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
const one = db.prepare('select * from phones where id = ?')
const topic = db.prepare('select * from phones where topic = ?')
const every = db.prepare('select * from phones')
const forget = db.prepare('delete from phones where id = ?')

export const connections = {
  save: (c: Connection) => {
    const say = (v: unknown) => (v ? JSON.stringify(v) : null)
    save.run(
      ...([c.id, c.network, c.topic, c.address, c.name, c.app ?? null, c.link ?? null] as const),
      ...[c.visitor, c.task, c.work, c.places, c.brings].map(say),
      c.made,
    )
  },
  get: (id: string) => read(one.get(id)),
  by: (t: string) => read(topic.get(t)),
  all: () => every.all().flatMap((r) => read(r) ?? []),
  forget: (id: string) => void forget.run(id),
}
/** Somebody else's site that one of our people connected. */
export interface Site {
  id: string
  network: NetworkId
  owner: string
  topic: string
  who: SiteWho
  visitor: string[]
  made: number
}
const siteOf = (r: Record<string, unknown> | undefined): Site | undefined =>
  r && {
    ...(r as unknown as Site),
    ...{ who: JSON.parse(String(r.who)), visitor: JSON.parse(String(r.visitor)) },
  }
const [putSite, oneSite, topicSite, everySite, dropSite] = [
  db.prepare(`insert or replace into sites (id, network, owner, topic, who, visitor, made)
    values (?, ?, ?, ?, ?, ?, ?)`),
  db.prepare('select * from sites where id = ?'),
  db.prepare('select * from sites where topic = ?'),
  db.prepare('select * from sites'),
  db.prepare('delete from sites where id = ?'),
] as const
export const sites = {
  save: (s: Site) =>
    void putSite.run(
      ...([s.id, s.network, s.owner, s.topic, JSON.stringify(s.who)] as const),
      ...([JSON.stringify(s.visitor), s.made] as const),
    ),
  get: (id: string) => siteOf(oneSite.get(id)),
  by: (t: string) => siteOf(topicSite.get(t)),
  all: () => everySite.all().flatMap((r) => siteOf(r) ?? []),
  forget: (id: string) => {
    dropSite.run(id)
    noAsks.run(id)
  },
}

/** Something a site wants signed. */
export interface Ask {
  id: number
  envelope: string
  /** We send it, and not the site. */
  sends: boolean
  until: number
}
const [putAsk, asksOf, asksBy, dropAsk, noAsks, oldAsks, busySites, lettersFrom, letters] = [
  db.prepare(`insert or replace into asks (site, id, until, sends, visitor, letters, envelope)
    values (?, ?, ?, ?, ?, ?, ?)`),
  db.prepare('select id, until, sends, envelope from asks where site = ? and until > ? order by rowid'),
  db.prepare('select site from asks where id = ? and until <= ?'),
  db.prepare('delete from asks where site = ? and id = ?'),
  db.prepare('delete from asks where site = ?'),
  db.prepare('delete from asks where until <= ?'),
  db.prepare('select distinct site from asks where until > ?'),
  db.prepare('select sum(letters) as n from asks where visitor = ?'),
  db.prepare('select sum(letters) as n from asks'),
] as const
/** Apart from the sites themselves, so nobody has to read all their papers to count them or to let one go. */
export const asks = {
  /** Oldest first, and only those the site still waits for. */
  of: (site: string): Ask[] =>
    asksOf.all(site, Date.now()).map((r) => ({ ...(r as unknown as Ask), sends: !!r.sends })),
  add: (s: Site, a: Ask) =>
    void putAsk.run(s.id, a.id, a.until, +a.sends, s.visitor[0] ?? '', a.envelope.length, a.envelope),
  drop: (site: string, id: number) => void dropAsk.run(site, id),
  /** Whose request of this number is over. Every site picks its own numbers, so two can have the same. */
  over: (id: number) => asksBy.all(id, Date.now()).map((r) => String(r.site)),
  clean: () => void oldAsks.run(Date.now()),
  busy: () => new Set(busySites.all(Date.now()).map((r) => String(r.site))),
  /** How many letters are kept, for one internet connection and for all. */
  letters: (visitor: string) => ({
    theirs: Number(lettersFrom.get(visitor)?.n ?? 0),
    all: Number(letters.get()?.n ?? 0),
  }),
}
export const closePhones = () => db.close()
