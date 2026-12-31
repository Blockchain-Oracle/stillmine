/**
 * What people chose to show about themselves: that their page can be seen, and a name. It's a file of its own, and only
 * the front writes it. Who follows whom isn't in it. There's a fingerprint for each, made with a secret that isn't
 * here, so a wallet is counted once and nobody can read out of the file who it was.
 */
import { createHmac } from 'node:crypto'
import { dirname, join } from 'node:path'
import type { NetworkId } from '@stillmine/core/config'
import { bareName, NAME, type NameWhy } from '@stillmine/core/social'
import { SAYS } from '@stillmine/core/social/say'
import { open } from '../market/store.ts'
import { FILE, settings } from '../settings.ts'

const DAY = 86_400_000
const STEPS = [
  `create table page (
     network text not null, address text not null, guard text not null, name text, bare text,
     shown integer not null, since integer not null, said text not null, primary key (network, address)
   ) strict, without rowid;
   create unique index page_bare on page (network, bare) where bare is not null;
   -- A name somebody gave up. It stays theirs for a while.
   create table old (
     network text not null, bare text not null, address text not null, name text not null, until integer not null,
     primary key (network, bare)
   ) strict, without rowid;
   create table renamed (network text not null, address text not null, at integer not null) strict;
   create index renamed_by on renamed (network, address, at);
   -- What a device may do small things with. Only its fingerprint, and which key it belongs to.
   create table pass (
     mark text primary key, network text not null, address text not null, key text not null, until integer not null
   ) strict, without rowid;
   create index pass_by on pass (network, address);
   create table once (id text primary key, at integer not null) strict, without rowid;
   create table fan (
     network text not null, person text not null, mark text not null, primary key (network, person, mark)
   ) strict, without rowid;
   create table copied (
     network text not null, person text not null, trade text not null, mark text not null,
     primary key (network, person, trade, mark)
   ) strict, without rowid;
   -- What Stellar says somebody did. It can be thrown away and read again.
   create table did (
     network text not null, address text not null, id text not null, at integer not null, said text not null,
     primary key (network, address, id)
   ) strict, without rowid;
   create table reached (
     network text not null, address text not null, id text not null, at integer not null, primary key (network, address)
   ) strict, without rowid;`,
]
const file = FILE === ':memory:' ? FILE : (process.env.PEOPLE ?? join(dirname(FILE), 'people.db'))
const db = open(file, STEPS)
const get = db.prepare('select * from page where network = ? and address = ?')
const shown = db.prepare('select * from page where network = ? and shown = 1 order by since')
const byBare = db.prepare('select address, name from page where network = ? and bare = ?')
const oldBy = db.prepare('select address, name from old where network = ? and bare = ? and until > ?')
const oldPut = db.prepare('insert or replace into old values (?, ?, ?, ?, ?)')
const oldGone = db.prepare('delete from old where network = ? and bare = ? and address = ?')
const changes = db.prepare('select count(*) n from renamed where network = ? and address = ? and at > ?')
const change = db.prepare('insert into renamed values (?, ?, ?)')
const put = db.prepare(
  `insert into page (network, address, guard, name, bare, shown, since, said) values (?, ?, ?, ?, ?, 1, ?, ?)
   on conflict do update set guard = excluded.guard, name = excluded.name, bare = excluded.bare,
     since = case when shown then since else excluded.since end, shown = 1, said = excluded.said`,
)
const off = db.prepare('update page set shown = 0 where network = ? and address = ?')
const passPut = db.prepare('insert or replace into pass values (?, ?, ?, ?, ?)')
const passGet = db.prepare('select address from pass where mark = ? and network = ? and until > ?')
const passes = db.prepare('select mark, key from pass where network = ? and address = ?')
const passGone = db.prepare('delete from pass where mark = ?')
const first = db.prepare('insert or ignore into once values (?, ?)')
const fanPut = db.prepare('insert or ignore into fan values (?, ?, ?)')
const fanGone = db.prepare('delete from fan where network = ? and person = ? and mark = ?')
const fans = db.prepare('select count(*) n from fan where network = ? and person = ?')
const copyPut = db.prepare('insert or ignore into copied values (?, ?, ?, ?)')
const copies = db.prepare(
  'select trade, count(*) n from copied where network = ? and person = ? group by trade',
)
const didPut = db.prepare('insert or ignore into did values (?, ?, ?, ?, ?)')
const didAll = db.prepare('select said from did where network = ? and address = ? order by at')
const reachedGet = db.prepare('select id from reached where network = ? and address = ?')
const reachedPut = db.prepare('insert or replace into reached values (?, ?, ?, ?)')

export interface Page {
  address: string
  guard: string
  name?: string
  shown: boolean
  /** In milliseconds. */
  since: number
}
const pageOf = (r: Record<string, unknown>): Page => ({
  ...{ address: String(r.address), guard: String(r.guard), shown: r.shown === 1, since: Number(r.since) },
  ...(r.name ? { name: String(r.name) } : {}),
})
function together<T>(work: () => T): T {
  db.exec('begin immediate')
  try {
    const said = work()
    db.exec('commit')
    return said
  } catch (e) {
    db.exec('rollback')
    throw e
  }
}
const markOf = (...what: string[]) =>
  createHmac('sha256', `people ${settings[0]?.secret ?? 'local'}`)
    .update(what.join(' '))
    .digest('hex')
    .slice(0, 32)

export const people = {
  page: (network: NetworkId, address: string) => {
    const r = get.get(network, address)
    return r && pageOf(r)
  },
  shown: (network: NetworkId) => shown.all(network).map(pageOf),
  /** Why they can't have this name, beyond what's wrong with the name itself. */
  taken(network: NetworkId, address: string, name: string): NameWhy | undefined {
    const bare = bareName(name)
    const has = byBare.get(network, bare) ?? oldBy.get(network, bare, Date.now())
    if (!has || has.address === address) return undefined
    const other = String(has.name)
    return other.toLowerCase() === name.toLowerCase() ? { code: 'taken' } : { code: 'like', name: other }
  },
  /** People may see it from now on. Says why not, when the name can't be theirs. */
  show(p: {
    network: NetworkId
    address: string
    guard: string
    name: string
    said: string
  }): NameWhy | undefined {
    const { network, address, guard, name, said } = p
    const now = Date.now()
    return together(() => {
      const had = this.page(network, address)?.name
      if (name && name !== had) {
        const why = this.taken(network, address, name)
        if (why) return why
        if (had && Number(changes.get(network, address, now - NAME.kept)?.n) >= NAME.changes)
          return { code: 'often' }
      }
      const bare = name ? bareName(name) : null
      put.run(network, address, guard, name || null, bare, now, said)
      if (had && had !== name) {
        change.run(network, address, now)
        if (bareName(had) !== bare) oldPut.run(network, bareName(had), address, had, now + NAME.kept)
      }
      if (bare) oldGone.run(network, bare, address)
      return undefined
    })
  },
  hide: (network: NetworkId, address: string) => void off.run(network, address),
  /** `false`: this number was used before. */
  isFirst: (once: string) => first.run(once, Date.now()).changes > 0,
  givePass: (network: NetworkId, address: string, key: string, mark: string) =>
    void passPut.run(mark, network, address, key, Date.now() + SAYS.pass),
  /** Whose device this is. */
  whose: (network: NetworkId, mark: string) => {
    const r = passGet.get(mark, network, Date.now())
    return r && String(r.address)
  },
  /** A key that was taken off the wallet takes its passes with it. */
  keepPasses(network: NetworkId, address: string, keys: readonly string[]) {
    for (const p of passes.all(network, address))
      if (!keys.includes(String(p.key))) passGone.run(String(p.mark))
  },
  follow: (network: NetworkId, person: string, who: string, on: boolean) =>
    void (on ? fanPut : fanGone).run(network, person, markOf('fan', network, person, who)),
  fans: (network: NetworkId, person: string) => Number(fans.get(network, person)?.n),
  copy: (network: NetworkId, person: string, trade: string, who: string) =>
    void copyPut.run(network, person, trade, markOf('copy', network, person, trade, who)),
  copied: (network: NetworkId, person: string): Record<string, number> =>
    Object.fromEntries(copies.all(network, person).map((r) => [String(r.trade), Number(r.n)])),

  /** The last thing we know they did. Everything after it is new. */
  reached: (network: NetworkId, address: string) =>
    reachedGet.get(network, address)?.id as string | undefined,
  learn: (
    network: NetworkId,
    address: string,
    list: readonly { id: string; at: number; said: unknown }[],
    newest: string,
  ) =>
    together(() => {
      for (const d of list) didPut.run(network, address, d.id, d.at, JSON.stringify(d.said))
      reachedPut.run(network, address, newest, Date.now())
    }),
  did: <T>(network: NetworkId, address: string) =>
    didAll.all(network, address).map((r) => JSON.parse(String(r.said)) as T),
}

const tidy = () => {
  const now = Date.now()
  db.prepare('delete from once where at < ?').run(now - DAY)
  db.prepare('delete from old where until < ?').run(now)
  db.prepare('delete from pass where until < ?').run(now)
  db.prepare('delete from renamed where at < ?').run(now - NAME.kept)
  // Nobody shows these, and nobody asked for a while.
  const gone = db.prepare(
    `select network, address from reached r where at < ? and not exists
     (select 1 from page p where p.network = r.network and p.address = r.address and p.shown = 1)`,
  )
  for (const { network, address } of gone.all(now - 2 * DAY) as { network: string; address: string }[]) {
    db.prepare('delete from did where network = ? and address = ?').run(network, address)
    db.prepare('delete from reached where network = ? and address = ?').run(network, address)
  }
}
tidy()
setInterval(tidy, DAY / 24).unref()
