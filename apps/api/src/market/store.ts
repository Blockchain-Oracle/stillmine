/**
 * Two files, and only the collector writes them. `market.db` can be thrown away and fetched again. `record.db` can't:
 * the free servers forget what's in it after eight days or a year, so it's copied every hour.
 */
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { NetworkId } from '@stillmine/core/config'
import { type HolderKind, STEPS, type Step } from '@stillmine/core/market/facts'
import type { By } from '@stillmine/core/trade/check'
import type { Ended } from '@stillmine/core/trade/ended'
import { FILE } from '../settings.ts'

export { STEPS, type Step }

export const FILES = {
  market: process.env.MARKET ?? join(dirname(FILE), 'market.db'),
  record: process.env.RECORD ?? join(dirname(FILE), 'record.db'),
}

const WEEK = 10_080
/** 1970 began on a Thursday, and a week begins on Monday. */
const MONDAY = 4 * 86_400
/** When the candle that holds this second starts. */
export function startOf(step: number, at: number): number {
  const long = step * 60
  const off = step === WEEK ? MONDAY : 0
  return Math.floor((at - off) / long) * long + off
}

/** Each change of a file is a numbered step. A new start does the missing ones in one go, or none of them. */
const MARKET = [
  `create table coin (id integer primary key, asset text not null unique) strict;
   create table candle (
     coin integer not null references coin,
     step integer not null check (step in (1, 5, 15, 60, 240, 1440, 10080)),
     at integer not null,
     open real not null, high real not null, low real not null, close real not null,
     volume real not null, trades integer not null,
     primary key (coin, step, at)
   ) strict, without rowid;
   create table holder (
     coin integer not null references coin, place integer not null check (place between 1 and 100),
     who text not null, units integer not null,
     primary key (coin, place)
   ) strict, without rowid;
   create table holders (
     coin integer not null references coin, day integer not null, many integer not null, top real,
     primary key (coin, day)
   ) strict, without rowid;
   create table made (list text primary key, body text not null, at integer not null) strict, without rowid;`,
  // Counted by ourselves now, from Stellar's own files. What was asked before counted empty accounts too.
  `drop table holder;
   drop table holders;
   create table holder (
     coin integer not null references coin, place integer not null check (place between 1 and 100),
     who text not null, kind text not null, part real not null,
     primary key (coin, place)
   ) strict, without rowid;
   create table held (
     coin integer primary key references coin, many integer not null, units text not null, at integer not null
   ) strict;
   create table supply (
     coin integer primary key references coin, units real not null, used integer not null, at integer not null
   ) strict;`,
  // What a contract is called, told from the program it runs.
  `alter table holder add column name text;`,
]
const RECORD = [
  `create table coin (id integer primary key, asset text not null unique) strict;
   create table account (id integer primary key, address text not null unique) strict;
   create table swap (
     op integer primary key, at integer not null, who integer not null references account,
     sold integer not null references coin, bought integer not null references coin,
     gave integer not null check (gave > 0), got integer not null check (got > 0), cents integer not null,
     hash blob check (length(hash) = 32)
   ) strict;
   create index swap_sold on swap (sold, at);
   create index swap_bought on swap (bought, at);
   create index swap_who on swap (who, at);
   create table day (
     coin integer not null references coin, step integer not null check (step in (1440, 10080)), at integer not null,
     open real not null, high real not null, low real not null, close real not null,
     volume real not null, trades integer not null,
     primary key (coin, step, at)
   ) strict, without rowid;
   create table oracle (
     coin integer not null references coin, at integer not null, price text not null, primary key (coin, at)
   ) strict, without rowid;
   create table rate (
     way text not null, day integer not null, own real not null, rewards real not null default 0, until integer,
     primary key (way, day)
   ) strict, without rowid;
   create table place (source text primary key, at text not null) strict, without rowid;`,
  // How each trade of somebody with one of our wallets ended, and the ones that are open. A market forgets both.
  `create table ended (
     network text not null, guard integer not null references account, way text not null, id text not null,
     hash text not null check (length(hash) = 64), at integer not null, said text not null,
     primary key (network, guard, way, id, hash)
   ) strict, without rowid;
   create index ended_at on ended (network, at);
   create table trading (
     network text not null, guard integer not null references account, way text not null, id text not null,
     owner integer not null references account, warned integer not null default 0,
     primary key (network, guard, way, id)
   ) strict, without rowid;`,
]

/** Before this one, several threads reading a file could break it. */
export function safeToRead(version: string): boolean {
  const [a = 0, b = 0, c = 0] = version.split('.').map(Number)
  return a > 3 || (a === 3 && (b > 51 || (b === 51 && c >= 3)))
}

export function open(file: string, steps: readonly string[]): DatabaseSync {
  mkdirSync(dirname(file), { recursive: true })
  const db = new DatabaseSync(file)
  // What was written in the last second may be lost with the power, and is read again from Stellar.
  db.exec(
    'pragma journal_mode = wal; pragma synchronous = normal; pragma busy_timeout = 5000; pragma foreign_keys = on',
  )
  const at = Number(db.prepare('pragma user_version').get()?.user_version)
  if (at < steps.length) {
    db.exec('begin immediate')
    try {
      for (const step of steps.slice(at)) db.exec(step)
      db.exec(`pragma user_version = ${steps.length}`)
      db.exec('commit')
    } catch (e) {
      db.exec('rollback')
      throw e
    }
  }
  return db
}

export interface Candle {
  at: number
  open: number
  high: number
  low: number
  close: number
  volume: number
  trades: number
}
/** One of those that have the most, by its address or by what it's called when it's many together. */
export interface Ranked {
  who: string
  kind: HolderKind
  part: number
  name?: string | undefined
}
export interface Swap {
  /** Stellar's own number for it, above what a plain number can hold. */
  op: bigint
  at: number
  who: string
  sold: string
  bought: string
  gave: bigint
  got: bigint
  cents: number
  hash?: string
}

/** Small numbers for long names. */
function numbers(db: DatabaseSync, table: 'coin' | 'account', column: 'asset' | 'address') {
  const put = db.prepare(`insert into ${table} (${column}) values (?) on conflict do nothing`)
  const get = db.prepare(`select id from ${table} where ${column} = ?`)
  const kept = new Map<string, number>()
  return (name: string): number => {
    const known = kept.get(name)
    if (known) return known
    put.run(name)
    const id = Number(get.get(name)?.id)
    if (kept.size > 20_000) kept.clear()
    kept.set(name, id)
    return id
  }
}

const COLUMNS = 'at, open, high, low, close, volume, trades'
export type Store = ReturnType<typeof writer>
export function writer() {
  const market = open(FILES.market, MARKET)
  const record = open(FILES.record, RECORD)
  const coin = numbers(market, 'coin', 'asset')
  const [recorded, account] = [numbers(record, 'coin', 'asset'), numbers(record, 'account', 'address')]
  /** Told again from outside: the outside is right. */
  const put = market.prepare(
    `insert or replace into candle (coin, step, ${COLUMNS}) values (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
  const add = market.prepare(
    `insert into candle (coin, step, ${COLUMNS}) values (?, ?, ?, ?, ?, ?, ?, ?, ?)
     on conflict do update set high = max(high, excluded.high), low = min(low, excluded.low),
       close = excluded.close, volume = volume + excluded.volume, trades = trades + excluded.trades`,
  )
  const swap = record.prepare(
    'insert or ignore into swap (op, at, who, sold, bought, gave, got, cents, hash) values (?, ?, ?, ?, ?, ?, ?, ?, ?)',
  )
  const heard = record.prepare('insert or ignore into oracle (coin, at, price) values (?, ?, ?)')
  const pays = record.prepare(
    `insert into rate (way, day, own, rewards, until) values (?, ?, ?, ?, ?)
     on conflict do update set own = excluded.own, rewards = excluded.rewards, until = excluded.until`,
  )
  const brought = record.prepare('insert or ignore into rate (way, day, own) values (?, ?, ?)')
  const supply = market.prepare('insert or replace into supply (coin, units, used, at) values (?, ?, ?, ?)')
  const held = market.prepare('insert or replace into held (coin, many, units, at) values (?, ?, ?, ?)')
  const unranked = market.prepare('delete from holder where coin = ?')
  const ranked = market.prepare(
    'insert into holder (coin, place, who, kind, part, name) values (?, ?, ?, ?, ?, ?)',
  )
  const place = record.prepare('insert or replace into place (source, at) values (?, ?)')
  const was = record.prepare('select at from place where source = ?')
  const made = market.prepare('insert or replace into made (list, body, at) values (?, ?, ?)')
  const finished = market.prepare(
    `select asset, step, ${COLUMNS} from candle join coin on coin.id = candle.coin where step in (1440, 10080) and at >= ?`,
  )
  const keep = record.prepare(
    `insert or replace into day (coin, step, ${COLUMNS}) values (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
  const values = (c: Candle) => [c.at, c.open, c.high, c.low, c.close, c.volume, c.trades] as const
  const together = (db: DatabaseSync, work: () => void) => {
    db.exec('begin immediate')
    try {
      work()
      db.exec('commit')
    } catch (e) {
      db.exec('rollback')
      throw e
    }
  }
  return {
    ...readers(market, record),
    /** Whole candles, as somebody else counted them. */
    candles: (asset: string, step: Step, list: readonly Candle[]) =>
      together(market, () => {
        const id = coin(asset)
        for (const c of list) put.run(id, step, ...values(c))
      }),
    /** Prices as they were paid, into every length at once. */
    paid: (list: readonly { asset: string; at: number; usd: number; volume: number }[]) =>
      together(market, () => {
        for (const { asset, at, usd, volume } of list)
          for (const step of STEPS)
            add.run(coin(asset), step, startOf(step, at), usd, usd, usd, usd, volume, 1)
      }),
    swaps: (list: readonly Swap[], source: string, upTo: string) =>
      together(record, () => {
        for (const s of list)
          swap.run(
            ...[s.op, s.at, account(s.who), recorded(s.sold), recorded(s.bought), s.gave, s.got, s.cents],
            s.hash ? Buffer.from(s.hash, 'hex') : null,
          )
        place.run(source, upTo)
      }),
    oracle: (list: readonly { asset: string; at: number; price: bigint }[], source: string, upTo: string) =>
      together(record, () => {
        for (const o of list) heard.run(recorded(o.asset), o.at, String(o.price))
        place.run(source, upTo)
      }),
    rate: (way: string, day: number, own: number, rewards = 0, until?: number) =>
      void pays.run(way, day, own, rewards, until ?? null),
    /** Days from before we looked, as somebody else counted them. Never over one of ours. */
    brought: (way: string, days: readonly (readonly [day: number, own: number])[]) =>
      together(record, () => {
        for (const [day, own] of days) brought.run(way, day, own)
      }),
    keepSupply: (asset: string, units: number, used: boolean, at: number) =>
      void supply.run(coin(asset), units, Number(used), at),
    /** Everybody who has some, counted once a week. */
    keepHeld: (asset: string, many: number, units: bigint, at: number) =>
      void held.run(coin(asset), many, String(units), at),
    /** Those with the most, looked at again every night. */
    keepRanks: (asset: string, list: readonly Ranked[]) =>
      together(market, () => {
        const id = coin(asset)
        unranked.run(id)
        for (const [i, r] of list.slice(0, 100).entries())
          ranked.run(id, i + 1, r.who, r.kind, r.part, r.name ?? null)
      }),
    ...trades(record, account),
    place: (source: string) => was.get(source)?.at as string | undefined,
    reached: (source: string, at: string) => void place.run(source, at),
    make: (list: string, body: string, at: number) => void made.run(list, body, at),
    /** Once a night. Old short candles go, and the long ones are written down for good. */
    tidy: (now: number) => {
      const days = finished.all(now - 15 * 86_400)
      together(record, () => {
        for (const d of days) {
          const c = d as unknown as Candle & { asset: string; step: number }
          keep.run(recorded(c.asset), c.step, ...values(c))
        }
        record.prepare('delete from swap where at < ?').run(now - 90 * 86_400)
      })
      market.prepare('delete from candle where step = 1 and at < ?').run(now - 14 * 86_400)
      market.prepare('delete from candle where step in (5, 15) and at < ?').run(now - 366 * 86_400)
      for (const db of [market, record]) db.exec('pragma optimize')
    },
    close: () => {
      market.close()
      record.close()
    },
  }
}

/** Trades of people with one of our wallets. */
function trades(record: DatabaseSync, account: (address: string) => number) {
  const opens = record.prepare(
    'insert or ignore into trading (network, guard, way, id, owner) values (?, ?, ?, ?, ?)',
  )
  const shuts = record.prepare('delete from trading where network = ? and guard = ? and way = ? and id = ?')
  const warns = record.prepare(
    'update trading set warned = ? where network = ? and guard = ? and way = ? and id = ?',
  )
  const all = record.prepare(
    `select g.address guard, o.address owner, t.way, t.id, t.warned from trading t
     join account g on g.id = t.guard join account o on o.id = t.owner where t.network = ?`,
  )
  const ends = record.prepare(
    'insert or ignore into ended (network, guard, way, id, hash, at, said) values (?, ?, ?, ?, ?, ?, ?)',
  )
  const is = record.prepare('select 1 from ended where network = ? and guard = ? and hash = ?')
  const lately = record.prepare(
    `select distinct a.address guard from ended e join account a on a.id = e.guard
     where e.network = ? and e.at > ?
       and (json_extract(e.said, '$.why') <> 'self' or json_extract(e.said, '$.by') = 'zenex')`,
  )
  type Key = { guard: string; by: By; id: string }
  return {
    openTrade: (network: NetworkId, t: Key & { owner: string }) =>
      void opens.run(network, account(t.guard), t.by, t.id, account(t.owner)),
    shutTrade: (network: NetworkId, t: Key) => void shuts.run(network, account(t.guard), t.by, t.id),
    warnTrade: (network: NetworkId, t: Key, level: number) =>
      void warns.run(level, network, account(t.guard), t.by, t.id),
    openTrades: (network: NetworkId) =>
      all.all(network).map((r) => ({
        ...{ guard: String(r.guard), owner: String(r.owner), by: String(r.way) as By },
        ...{ id: String(r.id), warned: Number(r.warned) },
      })),
    /** Whether it's news. */
    endTrade: (network: NetworkId, guard: string, e: Ended) =>
      Number(ends.run(network, account(guard), e.by, e.id, e.hash, e.at, JSON.stringify(e)).changes) > 0,
    knowsEnd: (network: NetworkId, guard: string, hash: string) => !!is.get(network, account(guard), hash),
    /** Whose trades ended since then in a way that pays their guard, so the money may still lie there. */
    closedSince: (network: NetworkId, at: number) => lately.all(network, at).map((r) => String(r.guard)),
  }
}

/** Where a maker's rules lie among what was made. */
export const rulesOf = (asset: string) => `rules ${asset}`

/** What both the collector and the front ask. */
function readers(market: DatabaseSync, record: DatabaseSync) {
  const last = market.prepare(
    `select ${COLUMNS} from candle where coin = (select id from coin where asset = ?) and step = ? and at < ?
     order by at desc limit ?`,
  )
  const large = record.prepare(
    `select s.at, a.address who, x.asset sold, y.asset bought, s.gave, s.got, s.cents, s.hash
     from swap s join account a on a.id = s.who join coin x on x.id = s.sold join coin y on y.id = s.bought
     where s.op > coalesce((select op from swap where at <= ? order by op desc limit 1), 0)
     order by s.cents desc limit ?`,
  )
  const newest = market.prepare('select asset, many from held join coin on coin.id = held.coin')
  const count = market.prepare(
    'select many, units, at from held where coin = (select id from coin where asset = ?)',
  )
  const exists = market.prepare(
    'select units, used from supply where coin = (select id from coin where asset = ?)',
  )
  const ranks = market.prepare(
    'select who, kind, part, name from holder where coin = (select id from coin where asset = ?) order by place',
  )
  const traded = record.prepare(
    // Stellar's own number is above what a plain number can hold.
    `select cast(s.op as text) op, s.at, a.address who, x.asset sold, s.gave, s.got, s.cents, s.hash
     from (
       select * from (select * from swap where sold = ?1 order by at desc limit ?2)
       union all select * from (select * from swap where bought = ?1 order by at desc limit ?2)
     ) s join account a on a.id = s.who join coin x on x.id = s.sold
     order by s.at desc limit ?2`,
  )
  const recorded = record.prepare('select id from coin where asset = ?')
  const pays = record.prepare(
    'select way, own, rewards from rate r where day = (select max(day) from rate where way = r.way)',
  )
  const rated = record.prepare('select day, own from rate where way = ? and day >= ? order by day')
  const body = market.prepare('select body, at from made where list = ?')
  const heard = record.prepare(
    `select at, price from oracle where coin = (select id from coin where asset = ?) and at % ? = 0
     order by at desc limit ?`,
  )
  const heardIn = record.prepare(
    `select at, price from oracle where coin = (select id from coin where asset = ?) and at between ? and ? order by at`,
  )
  const ended = record.prepare(
    `select said from ended where network = ? and guard = (select id from account where address = ?)
     order by at desc limit ?`,
  )
  const swaps = `select cast(s.op as text) op, s.at, a.address who, x.asset sold, y.asset bought, s.gave, s.got, s.cents, s.hash
     from swap s join account a on a.id = s.who join coin x on x.id = s.sold join coin y on y.id = s.bought`
  const [recent, theirs, final] = [
    record.prepare(`${swaps} where s.at >= ? and s.cents >= ? order by s.op desc limit ?`),
    record.prepare(
      `${swaps} where s.who = (select id from account where address = ?) order by s.at desc limit ?`,
    ),
    record.prepare(`${swaps} where s.cents >= ? order by s.op desc limit ?`),
  ]
  const busy = record.prepare(
    `select a.address who from (select who, count(*) n from swap where at >= ? and cents >= ? group by who having n > ?) b
     join account a on a.id = b.who`,
  )
  const whole = (r: Record<string, unknown>) => ({
    ...{
      op: String(r.op),
      at: Number(r.at),
      who: String(r.who),
      sold: String(r.sold),
      bought: String(r.bought),
    },
    ...{ gave: Number(r.gave) / 1e7, got: Number(r.got) / 1e7, usd: Number(r.cents) / 100 },
    ...(r.hash ? { hash: Buffer.from(r.hash as Uint8Array).toString('hex') } : {}),
  })
  return {
    /** Everybody's swaps since then, from so many cents up, the newest first. */
    recent: (since: number, cents: number, most: number) => recent.all(since, cents, most).map(whole),
    /** The very last ones, however long ago. */
    final: (cents: number, most: number) => final.all(cents, most).map(whole),
    /** What one address did, the newest first. */
    theirs: (who: string, most: number) => theirs.all(who, most).map(whole),
    /** Who did more than so many since then. */
    busy: (since: number, cents: number, most: number) =>
      new Set(busy.all(since, cents, most).map((r) => String(r.who))),
    /** How somebody's trades ended, the newest first. */
    ended: (network: NetworkId, guard: string, most: number) =>
      ended.all(network, guard, most).map((r) => JSON.parse(String(r.said)) as Ended),
    heardIn: (asset: string, from: number, to: number) =>
      heardIn.all(asset, from, to).map((r) => ({ at: Number(r.at), price: BigInt(String(r.price)) })),
    /** Reflector's prices at every full so many seconds, the newest first. In its own fourteen places. */
    heard: (asset: string, every: number, most: number) =>
      heard.all(asset, every, most).map((r) => ({ at: Number(r.at), price: BigInt(String(r.price)) })),
    /** The last ones before a moment, oldest first. */
    before: (asset: string, step: Step, at: number, most: number) =>
      (last.all(asset, step, at, most) as unknown as Candle[]).reverse(),
    /** The largest swaps since then. Stellar's numbers grow with time, so only those are looked at. */
    largest: (since: number, most: number) =>
      large.all(since, most).map((r) => ({
        at: Number(r.at),
        who: String(r.who),
        sold: String(r.sold),
        bought: String(r.bought),
        gave: Number(r.gave) / 1e7,
        got: Number(r.got) / 1e7,
        usd: Number(r.cents) / 100,
        hash: r.hash ? Buffer.from(r.hash as Uint8Array).toString('hex') : '',
      })),
    /** What was bought and sold of it most recently, the newest first. */
    traded: (asset: string, most: number) => {
      const id = recorded.get(asset)?.id
      if (!id) return []
      return traded.all(Number(id), most).map((r) => {
        const sold = String(r.sold) === asset
        return {
          at: Number(r.at),
          who: String(r.who),
          bought: !sold,
          units: Number(sold ? r.gave : r.got) / 1e7,
          usd: Number(r.cents) / 100,
          ...(r.hash ? { hash: Buffer.from(r.hash as Uint8Array).toString('hex') } : { op: String(r.op) }),
        }
      })
    },
    held: (asset: string) => {
      const r = count.get(asset)
      return r && { many: Number(r.many), units: BigInt(String(r.units)), at: Number(r.at) }
    },
    supply: (asset: string) => {
      const r = exists.get(asset)
      return r && { units: Number(r.units), used: !!r.used }
    },
    ranks: (asset: string) => ranks.all(asset) as unknown as Ranked[],
    many: () => new Map(newest.all().map((r) => [String(r.asset), Number(r.many)])),
    rates: () =>
      new Map(pays.all().map((r) => [String(r.way), { own: Number(r.own), more: Number(r.rewards) }])),
    /** What one brought day by day, the oldest first. */
    rated: (way: string, since: number) =>
      rated.all(way, since).map((r) => [Number(r.day), Number(r.own)] as [number, number]),
    list: (name: string) => {
      const r = body.get(name)
      return r && { body: String(r.body), at: Number(r.at) }
    },
  }
}

export type Reader = ReturnType<typeof readers>
/** For the front. It can't write, whatever it tries. Nothing while the collector hasn't made the files yet. */
export function reader(): Reader | undefined {
  try {
    const only = { readOnly: true, timeout: 2_000 }
    return readers(new DatabaseSync(FILES.market, only), new DatabaseSync(FILES.record, only))
  } catch {
    return undefined
  }
}
