/**
 * What the server must not forget: every action it has taken on, before it's sent, and every renewal and closing it
 * holds for someone. One file, one writer. A write takes well under a millisecond, so "written down first" costs
 * nobody any waiting.
 */
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { Coming } from '@stillmine/core/across/coming'
import type { Handed } from '@stillmine/core/chain'
import { atMinute, type NetworkId } from '@stillmine/core/config'
import type { Balance, ByLink, Onward, Reason, Way } from '@stillmine/core/flow'
import type { Trait } from '@stillmine/core/read/collectibles'
import type { ChangePapers } from '@stillmine/core/server'
import { FILE } from './settings.ts'

/** Test money is free, so anyone could fill a disk with it. Its file stops at 2 GB, and real money keeps its own. */
const ROOM: Partial<Record<NetworkId, number>> = { testnet: 500_000 }
mkdirSync(dirname(FILE), { recursive: true })
function open(network: NetworkId) {
  const db = new DatabaseSync(
    network === 'testnet' || FILE === ':memory:' ? FILE : FILE.replace(/(\.\w+)?$/, `-${network}$1`),
  )
  db.exec(`
  pragma journal_mode = wal;
  pragma synchronous = full;
  pragma busy_timeout = 5000;
  pragma secure_delete = on;
  pragma max_page_count = ${ROOM[network] ?? 4_294_967_294};
  create table if not exists jobs (
    network text not null, id text not null, guard text not null, owner text not null, kind text not null,
    call text not null, approvals text not null, until integer not null,
    state text not null, reason text, public integer not null default 0,
    carrier integer, envelope text, hash text, dies integer,
    block integer, balances text, fee integer,
    made integer not null, changed integer not null,
    primary key (network, id)
  );
  create index if not exists running on jobs (network, state);
  create index if not exists byguard on jobs (network, guard, made);
  create table if not exists links (
    network text not null, id text not null, guard text not null, owner text not null, link text not null,
    state text not null, next integer not null, made integer not null, primary key (network, id)
  );
  create index if not exists linksdue on links (network, state, next);
  create index if not exists linksof on links (network, owner, made);
  create table if not exists transfers (
    network text not null, id text not null, owner text not null, state text not null, about text not null,
    block integer not null, made integer not null, next integer not null, primary key (network, id)
  );
  create index if not exists transfersdue on transfers (network, state, next);
  create index if not exists transfersof on transfers (network, owner, made);
  create table if not exists guards (
    network text not null, guard text not null, owner text not null, primary key (network, guard)
  );
  create table if not exists papers (
    network text not null, owner text not null, hash text not null, number text not null, kind text not null,
    starts integer not null, until integer not null, envelope text not null, state text not null, made integer not null,
    primary key (network, owner, hash)
  );
  create table if not exists changes (
    network text not null, id text not null, owner text not null, guard text not null, papers text not null,
    state text not null, reason text, made integer not null, changed integer not null,
    most integer not null default 0, primary key (network, id)
  );
  create index if not exists changing on changes (network, state);
  create table if not exists permissions (
    network text not null, owner text not null, contract text not null, spender text not null, kind text not null,
    item text not null, block integer not null, primary key (network, owner, contract, spender, kind, item)
  );
  create table if not exists read (network text primary key, first integer not null, last integer not null);
  create table if not exists opened (network text not null, visitor text not null, at integer not null);
  create index if not exists openedat on opened (network, at);
  create table if not exists handed (
    network text not null, owner text not null, collection text not null, item text not null, sender text not null,
    receiver text not null, hash text not null, block integer not null, at integer not null,
    primary key (network, owner, hash, collection, item, receiver)
  );
  create index if not exists handedat on handed (network, owner, block);
  create table if not exists handed_read (
    network text not null, owner text not null, last integer not null, primary key (network, owner)
  );
  create table if not exists items (
    network text not null, collection text not null, item text not null, about text not null, at integer not null,
    primary key (network, collection, item)
  );
  create table if not exists spent (network text not null, at integer not null, units integer not null);
  create index if not exists spentat on spent (network, at);
  create table if not exists tries (network text not null, guard text not null, at integer not null);
  create index if not exists triesat on tries (network, guard, at);
  create table if not exists made (network text not null, guard text not null, primary key (network, guard));
`)
  // Files made before these were kept.
  const add = (table: string, column: string, kind: string) => {
    if (!db.prepare('select 1 from pragma_table_info(?) where name = ?').get(table, column))
      db.exec(`alter table ${table} add column ${column} ${kind}`)
  }
  add('changes', 'most', 'integer not null default 0')
  add('jobs', 'onward', 'text')
  add('jobs', 'link', 'text')
  add('jobs', 'fails', 'integer not null default 0')
  add('handed', 'sure', 'integer not null default 0')
  add('spent', 'guard', "text not null default ''")
  add('spent', 'what', "text not null default 'pay'")
  add('made', 'locked', 'integer not null default 1')
  add('made', 'at', 'integer not null default 0')
  add('made', 'coins', 'integer not null default 0')
  db.exec('create index if not exists jobhash on jobs (network, hash)')
  db.exec('create index if not exists spentby on spent (network, guard, at)')
  db.exec('create index if not exists spenton on spent (network, what, at)')
  return db
}
const files: Record<NetworkId, DatabaseSync> = { testnet: open('testnet'), mainnet: open('mainnet') }
/** The same question for each file. Say which. */
const prepare = (sql: string) => {
  const all = { testnet: files.testnet.prepare(sql), mainnet: files.mainnet.prepare(sql) }
  return (network: NetworkId) => all[network]
}

/** `halfway`: at its one-time address. `ended`: that one has paid the exchange, or given it back. */
export type JobState = 'taken' | 'sent' | 'happened' | 'refused' | 'already' | 'halfway' | 'ended'

/** The second half of a payment to an exchange, and how far it is. */
export interface Halfway extends Onward {
  /** When the present step began. */
  since: number
  way?: Way
  stuck?: Reason
  byHand?: boolean
  end?: { way: Way; hash?: string; block?: number }
}

export interface Row {
  network: NetworkId
  id: string
  guard: string
  owner: string
  kind: string
  call: string
  approvals: string[]
  until: number
  state: JobState
  reason?: Reason
  /** It has been in a block, so its approval is known to everyone until it ends. */
  public: boolean
  /** The account that carries it, and the exact bytes it carries. */
  carrier?: number
  envelope?: string
  hash?: string
  /** After this time, in seconds, those bytes can never land. */
  dies?: number
  block?: number
  balances?: Balance[]
  fee?: number
  made: number
  onward?: Halfway
  /** Sent by link. What becomes of the money there is in `links`. */
  link?: ByLink
  /** Times it landed and didn't work, since we started. */
  fails?: number
}

type Raw = Record<string, string | number | bigint | null>
const DAY = 86_400_000
const out = (r: Raw | undefined): Row | undefined =>
  r && {
    ...(Object.fromEntries(Object.entries(r).filter(([, v]) => v !== null)) as unknown as Row),
    approvals: JSON.parse(String(r.approvals)),
    public: r.public === 1,
    ...(r.reason && { reason: JSON.parse(String(r.reason)) }),
    ...(r.balances && { balances: JSON.parse(String(r.balances)) }),
    ...(r.onward && { onward: JSON.parse(String(r.onward)) }),
    ...(r.link && { link: JSON.parse(String(r.link)) }),
    ...(Number(r.fails) > 0 && { fails: Number(r.fails) }),
  }

const jobPut = prepare(`insert or replace into jobs
  (network, id, guard, owner, kind, call, approvals, until, state, reason, public, carrier, envelope, hash, dies,
   block, balances, fee, made, changed, onward, link, fails)
  values ($network, $id, $guard, $owner, $kind, $call, $approvals, $until, $state, $reason, $public, $carrier,
   $envelope, $hash, $dies, $block, $balances, $fee, $made, $changed, $onward, $link, $fails)`)
const jobGet = prepare('select * from jobs where network = ? and id = ?')
const jobsRunning = prepare("select * from jobs where network = ? and state in ('taken', 'sent', 'halfway')")
/** Only the owner's own key can put one here, so a stranger can't fill the list. One on its way counts too. */
const guardsOf = prepare(
  "select distinct guard from jobs where network = ? and owner = ? and kind = 'protect' and state <> 'refused'",
)
const jobsSafes = prepare(
  "select kind, call from jobs where network = ? and guard = ? and kind in ('protect', 'save', 'keep-only') and state in ('happened', 'already') order by made desc limit 8",
)
const jobsHelped = prepare(
  "select id, onward from jobs where network = ? and owner = ? and state = 'ended' order by made desc limit 200",
)
const jobByHash = prepare('select owner from jobs where network = ? and hash = ? limit 1')
const jobsSent = prepare(
  "select call from jobs where network = ? and owner = ? and kind = 'send' and onward is null and link is null and made between ? and ? limit 1000",
)
const tryPut = prepare('insert into tries values (?, ?, ?)')
const triesSince = prepare('select count(*) as n from tries where network = ? and guard = ? and at > ?')
/** What nobody needs once it's over: approvals, papers, and the call of one that never went. */
const jobsLighter = prepare(
  `update jobs set approvals = '[]', envelope = null, onward = json_remove(onward, '$.papers'),
   link = json_remove(link, '$.papers'),
   call = case when state = 'refused' then '' else call end
   where network = ? and state in ('happened', 'already', 'ended', 'refused') and changed < ? and approvals <> '[]'`,
)
const triesOld = prepare('delete from tries where network = ? and at < ?')

export const jobs = {
  save(r: Row) {
    jobPut(r.network).run({
      $network: r.network,
      $id: r.id,
      $guard: r.guard,
      $owner: r.owner,
      $kind: r.kind,
      $call: r.call,
      $approvals: JSON.stringify(r.approvals),
      $until: r.until,
      $state: r.state,
      $reason: r.reason ? JSON.stringify(r.reason) : null,
      $public: r.public ? 1 : 0,
      $carrier: r.carrier ?? null,
      $envelope: r.envelope ?? null,
      $hash: r.hash ?? null,
      $dies: r.dies ?? null,
      $block: r.block ?? null,
      $balances: r.balances ? JSON.stringify(r.balances) : null,
      $fee: r.fee ?? null,
      $made: r.made,
      $changed: Date.now(),
      $onward: r.onward ? JSON.stringify(r.onward) : null,
      $link: r.link ? JSON.stringify(r.link) : null,
      $fails: r.fails ?? 0,
    })
  },
  get: (network: NetworkId, id: string) => out(jobGet(network).get(network, id) as Raw | undefined),
  running: (network: NetworkId) => (jobsRunning(network).all(network) as Raw[]).map((r) => out(r) as Row),
  /** The calls that stored a safe, newest first. */
  storing: (network: NetworkId, guard: string) =>
    jobsSafes(network).all(network, guard) as { kind: string; call: string }[],
  /** Every guard this address has let move its coins. */
  guards: (network: NetworkId, owner: string) =>
    (guardsOf(network).all(network, owner) as { guard: string }[]).map((r) => r.guard),
  /** One-time addresses that have done their work, newest first. */
  helped: (network: NetworkId, owner: string) =>
    (jobsHelped(network).all(network, owner) as { id: string; onward: string }[]).map((r) => {
      const { helper, coin } = JSON.parse(r.onward) as Halfway
      return { id: r.id, helper, coin }
    }),
  /** Whose action a transaction of ours carried. */
  whose: (network: NetworkId, hash: string) =>
    (jobByHash(network).get(network, hash) as { owner: string } | undefined)?.owner,
  /** Every call this wallet approved to send something, between two moments. */
  sent: (network: NetworkId, owner: string, from: number, to: number) =>
    (jobsSent(network).all(network, owner, from, to) as { call: string }[]).map((r) => r.call),
  /** Every try counts, also one more of an action that was refused. Only its own keys can add to this. */
  tried: (network: NetworkId, guard: string) => tryPut(network).run(network, guard, Date.now()),
  since: (network: NetworkId, guard: string, at: number) =>
    Number((triesSince(network).get(network, guard, at) as Raw).n),
}

/** Money behind a link that we promised to bring home on its date. */
export interface LinkRow {
  network: NetworkId
  /** The payment's own number. */
  id: string
  guard: string
  owner: string
  link: ByLink
}
const linkPut = prepare("insert or replace into links values (?, ?, ?, ?, ?, 'waiting', ?, ?)")
const linksDue = prepare(
  "select network, id, guard, owner, link from links where network = ? and state = 'waiting' and next <= ? order by next limit 200",
)
const linkLater = prepare('update links set next = ? where network = ? and id = ?')
/** Its papers are no use to anyone now. Where it was stays known, in case something is left there. */
const linkOver = prepare(
  "update links set state = 'over', link = json_remove(link, '$.papers') where network = ? and id = ?",
)
const linksOf = prepare(
  "select id, link from links where network = ? and owner = ? and state = 'over' order by made desc limit 200",
)
type LinkRaw = Omit<LinkRow, 'link'> & { link: string }

/** Stellar goes by the time of its last block, and calls a paper too early for up to six seconds after its minute. */
const BEHIND = 10_000

export const links = {
  save: ({ network, id, guard, owner, link }: LinkRow) =>
    linkPut(network).run(
      network,
      id,
      guard,
      owner,
      JSON.stringify(link),
      atMinute(link.until) + BEHIND,
      Date.now(),
    ),
  due: (network: NetworkId): LinkRow[] =>
    (linksDue(network).all(network, Date.now()) as unknown as LinkRaw[]).map((r) => ({
      ...r,
      link: JSON.parse(r.link) as ByLink,
    })),
  later: ({ network, id }: LinkRow, ms: number) => linkLater(network).run(Date.now() + ms, network, id),
  over: ({ network, id }: LinkRow) => linkOver(network).run(network, id),
  /** Addresses whose link is over, newest first. */
  helped: (network: NetworkId, owner: string) =>
    (linksOf(network).all(network, owner) as { id: string; link: string }[]).map((r) => {
      const { helper, coin } = JSON.parse(r.link) as ByLink
      return { id: r.id, helper, coin }
    }),
}

/** Dollars coming from another network. */
export interface Transfer extends Coming {
  network: NetworkId
  owner: string
  guard: string
  /** The first block there that hasn't been searched for it. */
  block: number
  next: number
}
const transferPut = prepare('insert or replace into transfers values (?, ?, ?, ?, ?, ?, ?, ?)')
const transferGet = prepare('select * from transfers where network = ? and id = ?')
const transfersDue = prepare(
  // What's on its way comes before what may never have left. A hundred for each of the others, so nobody can fill up
  // the line for one of them with what never happens, and have everyone else wait behind it.
  `select network, id, owner, state, about, block, made, next from (
     select *, row_number() over (partition by state, iif(state = 'left', '', about ->> '$.from') order by next) as place
     from transfers where network = ? and state in ('asked', 'left') and next <= ?)
   where place <= 100 order by state = 'asked', next`,
)
const transfersOf = prepare(
  `select * from transfers where network = ? and owner = ?
   and (state = 'left' or (state = 'here' and next > ?)) order by made desc limit 50`,
)
const transferHashes = prepare(
  "select about ->> '$.hash' as hash from transfers where network = ? and owner = ? and about ->> '$.from' = ?",
)
const transferLater = prepare(
  'update transfers set next = ? where network = ? and id = ? and state = ? and next = ?',
)
const transferSearched = prepare('update transfers set block = ? where network = ? and id = ?')
const transfersOld = prepare(
  "delete from transfers where network = ? and made < ? and state in ('gone', 'here')",
)
interface TransferRaw {
  network: NetworkId
  id: string
  owner: string
  state: Coming['state']
  about: string
  block: number
  made: number
  next: number
}
const transfer = ({ about, ...r }: TransferRaw): Transfer => ({ ...JSON.parse(about), ...r })

export const transfers = {
  save: ({ network, id, owner, state, block, made, next, ...about }: Transfer) =>
    // Once it's over, `next` says when that was.
    transferPut(network).run(
      ...[network, id, owner, state, JSON.stringify(about), block, made],
      state === 'here' ? Date.now() : next,
    ),
  get: (network: NetworkId, id: string) => {
    const r = transferGet(network).get(network, id) as unknown as TransferRaw | undefined
    return r && transfer(r)
  },
  due: (network: NetworkId) =>
    (transfersDue(network).all(network, Date.now()) as unknown as TransferRaw[]).map(transfer),
  /** On its way, or here since then. */
  of: (network: NetworkId, owner: string, since: number) =>
    (transfersOf(network).all(network, owner, since) as unknown as TransferRaw[]).map(transfer),
  hashes: (network: NetworkId, owner: string, from: string) =>
    (transferHashes(network).all(network, owner, from) as { hash: string | null }[]).flatMap(
      (r) => r.hash ?? [],
    ),
  later: ({ network, id, state, next }: Transfer, at: number) =>
    transferLater(network).run(at, network, id, state, next),
  searched: ({ network, id }: Transfer, block: number) => transferSearched(network).run(block, network, id),
}

const guardPut = prepare('insert or ignore into guards values (?, ?, ?)')
const guardsBy = prepare('select guard from guards where network = ? and owner = ? order by rowid')
const guardGet = prepare('select owner from guards where network = ? and guard = ?')
const madePut = prepare('insert or ignore into made (network, guard, locked, at) values (?, ?, 0, ?)')
const madeCoins = prepare('update made set coins = max(coins, ?) where network = ? and guard = ?')
const madeGone = prepare('delete from made where network = ? and guard = ?')
const madeGet = prepare('select locked, at, coins from made where network = ? and guard = ?')
const madeLock = prepare('update made set locked = 1 where network = ? and guard = ?')
/** An address has one wallet. The ones it had before aren't ours to pay for anymore. */
const madeOnly = prepare(
  `delete from made where network = ? and guard <> ? and locked = 1
   and guard in (select guard from guards where network = ? and owner = ?)`,
)
const openedOld = prepare('delete from opened where network = ? and at < ?')
const openedPut = prepare('insert into opened values (?, ?, ?)')
const openedEach = prepare('select count(*) as n from opened where network = ? and visitor = ? and at > ?')
/** Coins, locks and renewals are counted beside new wallets, under names that start with their own word. */
const openedAll = prepare(
  "select count(*) as n from opened where network = ? and at > ? and substr(visitor, 1, instr(visitor, ' ')) = ?",
)

export const wallets = {
  /** Only what the guard itself says on Stellar. It never changes there, so neither does this. */
  protects: (network: NetworkId, guard: string, owner: string) =>
    guardPut(network).run(network, guard, owner),
  ownerOf: (network: NetworkId, guard: string) =>
    (guardGet(network).get(network, guard) as { owner: string } | undefined)?.owner,
  guardsOf: (network: NetworkId, owner: string) =>
    (guardsBy(network).all(network, owner) as { guard: string }[]).map((r) => r.guard),
  opened: (network: NetworkId, visitor: string) => openedPut(network).run(network, visitor, Date.now()),
  openedSince: (network: NetworkId, visitor: string, at: number) => ({
    each: Number((openedEach(network).get(network, visitor, at) as Raw).n),
    all: Number((openedAll(network).get(network, at, visitor.slice(0, visitor.indexOf(' ') + 1)) as Raw).n),
  }),
  /** Made through us, so it's counted among the few we make in a day. Anyone can make one without us. */
  /** We're making it. Anyone can ask for a hundred, so it isn't one of ours until its address is locked. */
  made: (network: NetworkId, guard: string) => madePut(network).run(network, guard, Date.now()),
  locked: (network: NetworkId, owner: string, guard: string) => {
    if (!madeLock(network).run(network, guard).changes) return
    madeOnly(network).run(network, guard, network, owner)
  },
  isOurs: (network: NetworkId, guard: string) => madeGet(network).get(network, guard)?.locked === 1,
  /** After a few days it's a stranger's. Whoever comes back to finish it later can still do that. */
  isNew: (network: NetworkId, guard: string) => {
    const m = madeGet(network).get(network, guard)
    return m?.locked === 0 && Number(m.at) > Date.now() - 3 * DAY
  },
  /** The most coins it has asked us to look after at once, while it was being made. */
  brings: (network: NetworkId, guard: string, coins: number) => madeCoins(network).run(coins, network, guard),
  coinsOf: (network: NetworkId, guard: string) => Number(madeGet(network).get(network, guard)?.coins ?? 0),
  /** Its address went to a normal key, so it's nobody's wallet now. */
  left: (network: NetworkId, guard: string) => madeGone(network).run(network, guard),
}

/** Twice as much for the wider place, and twice that for the widest: neighbours share them. */
const WIDER = 2
/** `from`: the places one visitor is at, the narrowest first. Something counts for each of them. */
export const perVisitor = {
  may: (network: NetworkId, what: string, from: string[], most: { each: number; all: number }) =>
    from.every((place, i) => {
      const { each, all } = wallets.openedSince(network, `${what}${i || ''} ${place}`, Date.now() - DAY)
      return each < most.each * WIDER ** i && (i > 0 || all < most.all)
    }),
  add: (network: NetworkId, what: string, from: string[]) =>
    from.forEach((place, i) => void wallets.opened(network, `${what}${i || ''} ${place}`)),
}

const spentPut = prepare('insert into spent (network, at, units, guard, what) values (?, ?, ?, ?, ?)')
const spentSince = prepare(
  'select coalesce(sum(units), 0) as n from spent where network = ? and what = ? and at > ?',
)
// What was given away is counted for good.
const spentOld = prepare("delete from spent where at < ? and what <> 'gift'")
const spentEver = prepare('select coalesce(sum(units), 0) as n from spent where network = ? and what = ?')
const spentBy = prepare(
  'select coalesce(sum(units), 0) as n from spent where network = ? and what = ? and guard = ? and at > ?',
)
const spentStrange = prepare(
  `select coalesce(sum(units), 0) as n from spent s where network = ? and what = ? and guard <> '' and at > ?
   and not exists (select 1 from made m where m.network = s.network and m.guard = s.guard and m.locked = 1)`,
)
const sum = (r: unknown) => BigInt((r as { n: number }).n)

/** What it was for. Each has a day of its own, so spending on one can't stop another. */
export type Cost = 'pay' | 'safety' | 'gift' | 'setup' | 'change' | 'renewal' | 'bring'
/** What we paid for others, in XLM's smallest unit. */
export const spent = {
  /** `guard`: the wallet it was for, if it was for one. */
  add: (network: NetworkId, what: Cost, units: number | bigint, guard = '') => {
    spentPut(network).run(network, Date.now(), units, guard, what)
    spentOld(network).run(Date.now() - 2 * DAY)
  },
  today: (network: NetworkId, what: Cost) => sum(spentSince(network).get(network, what, Date.now() - DAY)),
  ever: (network: NetworkId, what: Cost) => sum(spentEver(network).get(network, what)),
  by: (network: NetworkId, what: Cost, guard: string, since = Date.now() - DAY) =>
    sum(spentBy(network).get(network, what, guard, since)),
  /** For wallets that aren't ours: made without us, or never finished. */
  byStrangers: (network: NetworkId, what: Cost) =>
    sum(spentStrange(network).get(network, what, Date.now() - DAY)),
}

/** Transactions an account has agreed to, waiting for their moment. No key is needed to send them. */
export interface Paper {
  network: NetworkId
  owner: string
  hash: string
  number: string
  kind: 'renewal' | 'closing'
  starts: number
  until: number
  envelope: string
}
// One we had given up on comes back if it's handed in again. Whether it counts is still the account's to say.
const paperPut = prepare(
  `insert into papers values (?, ?, ?, ?, ?, ?, ?, ?, 'offered', ?)
   on conflict do update set state = 'offered', made = excluded.made where state <> 'waiting'`,
)
const paperState = prepare(
  "update papers set state = ? where network = ? and owner = ? and hash = ? and state <> 'dead'",
)
const papersOf = prepare(
  "select hash, number from papers where network = ? and owner = ? and state <> 'dead'",
)
const papersDue = prepare(
  "select * from papers where network = ? and kind = 'renewal' and state = 'waiting' and starts <= ?",
)
const papersWaiting = prepare(
  "select * from papers where network = ? and owner = ? and kind = 'renewal' and state = 'waiting' order by starts",
)
const paperLater = prepare('update papers set starts = ? where network = ? and owner = ? and hash = ?')
const papersOffered = prepare(
  "select distinct owner from papers where network = ? and state = 'offered' and made > ?",
)

const together = <T>(network: NetworkId, work: () => T): T => {
  const db = files[network]
  db.exec('begin immediate')
  try {
    const out = work()
    db.exec('commit')
    return out
  } catch (e) {
    db.exec('rollback')
    throw e
  }
}

export const papers = {
  /** New ones are kept beside the old ones. Which of them count is for the account on Stellar to say. */
  offer: (list: Paper[]) =>
    list[0] &&
    together(list[0].network, () => {
      for (const p of list)
        paperPut(p.network).run(
          p.network,
          p.owner,
          p.hash,
          p.number,
          p.kind,
          p.starts,
          p.until,
          p.envelope,
          Date.now(),
        )
    }),
  /**
   * What the account says now: `agreed`, every hash among its signers, and `at`, its number. One whose number has
   * passed can never be used again. One it just hasn't agreed to stays as it is: a change may still be on its way.
   */
  settle: (network: NetworkId, owner: string, { agreed, at }: { agreed: string[]; at: bigint }) =>
    together(network, () => {
      for (const { hash, number } of papersOf(network).all(network, owner) as {
        hash: string
        number: string
      }[])
        if (BigInt(number) <= at) paperState(network).run('dead', network, owner, hash)
        else if (agreed.includes(hash)) paperState(network).run('waiting', network, owner, hash)
    }),
  /** Renewals whose block has come, one for each address: the one its account's number reaches first. */
  due: (network: NetworkId, block: number) => {
    const all = papersDue(network).all(network, block) as unknown as Paper[]
    const first = new Map<string, Paper>()
    for (const p of all) {
      const before = first.get(p.owner)
      if (!before || BigInt(p.number) < BigInt(before.number)) first.set(p.owner, p)
    }
    return [...first.values()]
  },
  /** What still waits for this address, soonest first. Nothing in them is secret: anyone may send one when it's time. */
  waiting: (network: NetworkId, owner: string) =>
    papersWaiting(network).all(network, owner) as unknown as Paper[],
  /** Not needed yet, or it didn't work: look again at this block. */
  later: (p: Paper, block: number) => paperLater(p.network).run(block, p.network, p.owner, p.hash),
  /** Whose are still undecided, for when we stopped in the middle. */
  undecided: (network: NetworkId, since: number) =>
    (papersOffered(network).all(network, since) as { owner: string }[]).map((r) => r.owner),
}

/** A change to a locked wallet that we promised to finish. */
export interface ChangeRow {
  network: NetworkId
  id: string
  owner: string
  guard: string
  /** Gone as soon as it's over: whoever read one that was never used would have forever to work on its key. */
  papers?: ChangePapers
  state: 'running' | 'closed' | 'stopped'
  reason?: Reason
  made: number
  /** What it may cost us, held back from the day's limit from the start. */
  most: number
}
const changePut = prepare('insert or replace into changes values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
const changeGet = prepare('select * from changes where network = ? and id = ?')
const changesRunning = prepare("select * from changes where network = ? and state = 'running'")
const changesSince = prepare(
  `select coalesce(sum(most), 0) as n, coalesce(sum(case when guard = ? then most end), 0) as mine
   from changes where network = ? and made > ?`,
)
const changesStrange = prepare(
  `select coalesce(sum(most), 0) as n from changes c where network = ? and made > ?
   and not exists (select 1 from made m where m.network = c.network and m.guard = c.guard and m.locked = 1)`,
)
const changeOut = (r: Raw | undefined): ChangeRow | undefined =>
  r && {
    ...(r as unknown as ChangeRow),
    papers: r.papers ? JSON.parse(String(r.papers)) : undefined,
    reason: r.reason ? JSON.parse(String(r.reason)) : undefined,
  }

export const changes = {
  save: (r: ChangeRow) =>
    changePut(r.network).run(
      r.network,
      r.id,
      r.owner,
      r.guard,
      r.papers ? JSON.stringify(r.papers) : '',
      r.state,
      r.reason ? JSON.stringify(r.reason) : null,
      r.made,
      Date.now(),
      r.most,
    ),
  get: (network: NetworkId, id: string) => changeOut(changeGet(network).get(network, id) as Raw | undefined),
  running: (network: NetworkId) =>
    (changesRunning(network).all(network) as Raw[]).map((r) => changeOut(r) as ChangeRow),
  /** What was held back for changes since then. */
  since: (network: NetworkId, guard: string, at: number) => {
    const { n, mine } = changesSince(network).get(guard, network, at) as Raw
    const { n: strangers } = changesStrange(network).get(network, at) as Raw
    return { each: Number(mine), all: Number(n), strangers: Number(strangers) }
  },
}

/** Permissions we write down for one address: from one contract that isn't a coin, and all together. */
const MOST_GIVEN_ONE = 50
const MOST_GIVEN = 1_000

export interface PermissionRow {
  contract: string
  to: string
  of: 'coin' | 'collection' | 'item'
  item?: string
}
const permissionPut = prepare('insert or replace into permissions values (?, ?, ?, ?, ?, ?, ?)')
const permissionsOf = prepare(
  'select contract, spender, kind, item from permissions where network = ? and owner = ?',
)
const permissionsOld = prepare('delete from permissions where network = ? and block < ?')
const permissionsBy = prepare(
  `select count(*) as n, coalesce(sum(contract = ?), 0) as same from
   (select contract from permissions where network = ? and owner = ? limit 2000)`,
)
const readPut = prepare('insert or replace into read values (?, ?, ?)')
const readGet = prepare('select first, last from read where network = ?')

export const permissions = {
  save: (
    network: NetworkId,
    list: (PermissionRow & { from: string; block: number; sure: boolean })[],
    read: { first: number; last: number },
  ) =>
    together(network, () => {
      for (const p of list) {
        // A coin on Stellar's own system only says so when its owner did. Any other contract can say it did.
        if (!p.sure) {
          const { n, same } = permissionsBy(network).get(p.contract, network, p.from) as Raw
          // The first from a new contract still gets in, or a crowd of them could hide one that matters.
          const most = Number(same) ? MOST_GIVEN : MOST_GIVEN * 1.3
          if (Number(n) >= most || Number(same) >= MOST_GIVEN_ONE) continue
        }
        permissionPut(network).run(network, p.from, p.contract, p.to, p.of, p.item ?? '', p.block)
      }
      readPut(network).run(network, read.first, read.last)
    }),
  of: (network: NetworkId, owner: string): PermissionRow[] =>
    (permissionsOf(network).all(network, owner) as Record<string, string>[]).map((r) => ({
      contract: r.contract as string,
      to: r.spender as string,
      of: r.kind as PermissionRow['of'],
      ...(r.item && { item: r.item }),
    })),
  /** The blocks we've read without a gap. */
  read: (network: NetworkId) => readGet(network).get(network) as { first: number; last: number } | undefined,
  forget: (network: NetworkId, before: number) => permissionsOld(network).run(network, before),
}

const handedPut = prepare(
  `insert into handed (network, owner, collection, item, sender, receiver, hash, block, at, sure)
   values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) on conflict do update set sure = max(sure, excluded.sure)`,
)
/** The newest word on each thing, newest first. */
const handedLast = prepare(
  `select collection, item, sender, receiver, block, max(block * 1000000 + rowid % 1000000) as n, at from handed
   where network = ? and owner = ? group by collection, item order by n desc`,
)
const handedBetween = prepare(
  "select * from handed where network = ? and owner = ? and block >= ? and block < ? and hash <> '' order by block desc limit 300",
)
const handedLately = prepare(
  `select collection, count(*) as n from handed
   where network = ? and owner = ? and at > ? and sure = 0 and hash <> '' group by collection`,
)
const handedByHand = prepare("select count(*) as n from handed where network = ? and owner = ? and hash = ''")
/** What they had at some time, and whether they wanted it. */
const handedHad = prepare(
  `select collection, item, receiver, max(sure or hash = '') as asked from handed
   where network = ? and owner = ? group by collection, item, receiver`,
)
const handedRead = prepare('select last from handed_read where network = ? and owner = ?')
const handedSaw = prepare('insert or replace into handed_read values (?, ?, ?)')
const handedBehind = prepare(
  `select distinct g.owner from guards g left join handed_read r on r.network = g.network and r.owner = g.owner
   where g.network = ? and coalesce(r.last, 0) < ? limit 500`,
)
const itemPut = prepare('insert or replace into items values (?, ?, ?, ?, ?)')
/** One nobody kept, and nobody has looked at for a long time. It's asked again if somebody does. */
const itemsOld = prepare(
  `delete from items where network = ? and at < ? and not exists (select 1 from handed h
   where h.network = items.network and h.collection = items.collection and h.item = items.item
   and (h.sure or h.hash = ''))`,
)
const itemGet = prepare('select about from items where network = ? and collection = ? and item = ?')

/** What a collectible says about itself. */
export interface About {
  name?: string
  about?: string
  /** Where its picture is. */
  picture?: string
  traits?: Trait[]
  site?: string
  collection?: string
  at: number
  /** It answered. If not, it's asked again sooner. */
  done: boolean
}
type HandedRow = Pick<Handed, 'collection' | 'id' | 'from' | 'to' | 'block' | 'at'>
/** `sure`: the wallet itself approved it. What a collection announces is only its own word. */
export type Move = Handed & { sure: boolean }
const nameOfItem = (collection: unknown, id: unknown) => `${collection} ${id}`

/** Collectibles that came to or left an address, for as long as we've watched it. */
export const items = {
  save: (network: NetworkId, owner: string, list: Move[]) =>
    list.length &&
    together(network, () => {
      for (const h of list)
        handedPut(network).run(
          ...[network, owner, h.collection, h.id, h.from ?? '', h.to, h.hash, h.block, h.at],
          h.sure ? 1 : 0,
        )
    }),
  /** Where the last word says one of `theirs` has it. */
  held: (network: NetworkId, owner: string, theirs: string[]): HandedRow[] =>
    (handedLast(network).all(network, owner) as Record<string, string | number>[])
      .filter((r) => theirs.includes(String(r.receiver)))
      .map((r) => ({
        collection: String(r.collection),
        id: String(r.item),
        ...(r.sender && { from: String(r.sender) }),
        to: String(r.receiver),
        block: Number(r.block),
        at: Number(r.at),
      })),
  /** Every one they had at some time, as "collection number", and which of those they asked for. */
  had: (network: NetworkId, owner: string, theirs: string[]) => {
    const rows = handedHad(network).all(network, owner) as Record<string, string | number>[]
    const named = (r: Record<string, string | number>) => nameOfItem(r.collection, r.item)
    return {
      ever: new Set(rows.filter((r) => theirs.includes(String(r.receiver))).map(named)),
      asked: new Set(rows.filter((r) => r.asked).map(named)),
    }
  },
  nameOf: (h: Pick<Handed, 'collection' | 'id'>) => nameOfItem(h.collection, h.id),
  /** The collections this address dealt with itself. */
  chosen: (network: NetworkId, owner: string) =>
    new Set(
      (handedHad(network).all(network, owner) as Record<string, string | number>[])
        .filter((r) => r.asked)
        .map((r) => String(r.collection)),
    ),
  byHand: (network: NetworkId, owner: string) => Number((handedByHand(network).get(network, owner) as Raw).n),
  between: (network: NetworkId, owner: string, from: number, before: number): Move[] =>
    (handedBetween(network).all(network, owner, from, before) as Record<string, string | number>[]).map(
      (r) => ({
        collection: String(r.collection),
        id: String(r.item),
        ...(r.sender && { from: String(r.sender) }),
        to: String(r.receiver),
        hash: String(r.hash),
        block: Number(r.block),
        at: Number(r.at),
        sure: r.sure === 1,
      }),
    ),
  /** What others sent since then, by collection. */
  lately: (network: NetworkId, owner: string, at: number) =>
    new Map(
      (handedLately(network).all(network, owner, at) as Raw[]).map((r) => [
        String(r.collection),
        Number(r.n),
      ]),
    ),
  last: (network: NetworkId, owner: string) =>
    (handedRead(network).get(network, owner) as { last: number } | undefined)?.last,
  saw: (network: NetworkId, owner: string, last: number) => handedSaw(network).run(network, owner, last),
  /** Whose we haven't read since that block. */
  behind: (network: NetworkId, before: number) =>
    (handedBehind(network).all(network, before) as { owner: string }[]).map((r) => r.owner),
  describe: (network: NetworkId, collection: string, id: string, a: About) =>
    itemPut(network).run(network, collection, id, JSON.stringify(a), a.at),
  about: (network: NetworkId, collection: string, id: string): About | undefined => {
    const r = itemGet(network).get(network, collection, id) as { about: string } | undefined
    return r && JSON.parse(r.about)
  },
}

/** Once in a while: what's over keeps its answer, and loses what it carried. */
export function tidy(network: NetworkId) {
  const now = Date.now()
  jobsLighter(network).run(network, now - DAY)
  triesOld(network).run(network, now - 2 * DAY)
  openedOld(network).run(network, now - 8 * DAY)
  itemsOld(network).run(network, now - 30 * DAY)
  transfersOld(network).run(network, now - 30 * DAY)
}

export const close = () => Object.values(files).forEach((db) => void db.close())
