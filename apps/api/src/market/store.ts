/**
 * Two files, and only the collector writes them. `market.db` can be thrown away and fetched again. `record.db` can't:
 * the free servers forget what's in it after eight days or a year, so it's copied every hour.
 */
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { FILE } from '../settings.ts'

export const FILES = {
  market: process.env.MARKET ?? join(dirname(FILE), 'market.db'),
  record: process.env.RECORD ?? join(dirname(FILE), 'record.db'),
}

/** Lengths of a candle, in minutes. */
export const STEPS = [1, 5, 15, 60, 240, 1440, 10080] as const
export type Step = (typeof STEPS)[number]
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
    `insert into rate (way, day, own, rewards) values (?, ?, ?, ?)
     on conflict do update set own = excluded.own, rewards = excluded.rewards`,
  )
  const held = market.prepare(
    'insert into holders (coin, day, many) values (?, ?, ?) on conflict do update set many = excluded.many',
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
    rate: (way: string, day: number, own: number, rewards = 0) => void pays.run(way, day, own, rewards),
    holders: (asset: string, day: number, many: number) => void held.run(coin(asset), day, many),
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
  const newest = market.prepare(
    'select asset, many from holders h join coin on coin.id = h.coin where day = (select max(day) from holders where coin = h.coin)',
  )
  const pays = record.prepare(
    'select way, own, rewards from rate r where day = (select max(day) from rate where way = r.way)',
  )
  const body = market.prepare('select body, at from made where list = ?')
  return {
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
    many: () => new Map(newest.all().map((r) => [String(r.asset), Number(r.many)])),
    rates: () =>
      new Map(pays.all().map((r) => [String(r.way), { own: Number(r.own), more: Number(r.rewards) }])),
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
