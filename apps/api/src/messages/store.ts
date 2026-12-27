/**
 * Which phones want to hear about which addresses, and which sites. It's a file of its own: a phone's number for messages beside the
 * addresses on it says more about somebody than anything else we keep, so it's easy to look after and to throw away.
 */
import { DatabaseSync } from 'node:sqlite'
import { isAddress } from '@stillmine/core/address'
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
}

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
  pragma max_page_count = 100000;
  -- What it's about: an address, or the number of a site.
  create table if not exists hears (
    network text not null, about text not null, token text not null, kind text not null, language text not null,
    mark text not null, at integer not null, primary key (network, about, token)
  );
  create index if not exists hearsby on hears (token);
  create table if not exists warned (
    network text not null, owner text not null, at integer not null, primary key (network, owner)
  );
  create table if not exists place (network text primary key, block integer not null);
`)
const put = db.prepare('insert or replace into hears values (?, ?, ?, ?, ?, ?, ?)')
const forget = db.prepare('delete from hears where token = ?')
const known = db.prepare('select 1 from hears where token = ? limit 1')
const old = db.prepare('delete from hears where at < ?')
const many = db.prepare('select count(*) as n from hears')
const of = db.prepare('select token, kind, language, mark from hears where network = ? and about = ?')
const owners = db.prepare("select distinct about from hears where network = ? and about glob '[GC]*'")
const isWarned = db.prepare('select 1 from warned where network = ? and owner = ?')
const warn = db.prepare('insert or replace into warned values (?, ?, ?)')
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
      for (const { network, about, mark } of all)
        put.run(network, about, p.token, p.kind, p.language, mark, now)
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
    unheard.run()
    heard.clear()
  },
  of: ({ network, about }: About) => of.all(network, about) as unknown as (Phone & { mark: string })[],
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
    unheard.run()
    heard.clear()
  },
}
/** Told once that a loan is close, and again only after it had been safe in between. */
export const warned = {
  is: (network: NetworkId, owner: string) => !!isWarned.get(network, owner),
  set: (network: NetworkId, owner: string) => void warn.run(network, owner, Date.now()),
  over: (network: NetworkId, owner: string) => void calm.run(network, owner),
}
/** How far we've heard on each network, so what came while our server started over is still told. */
const place = db.prepare('select block from place where network = ?')
const move = db.prepare('insert or replace into place values (?, ?)')
export const heardTo = {
  of: (network: NetworkId) => Number(place.get(network)?.block ?? 0),
  set: (network: NetworkId, block: number) => void move.run(network, block),
}
