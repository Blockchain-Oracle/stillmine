/**
 * What the server must not forget: every action it has taken on, before it's sent, and every renewal and closing it
 * holds for someone. One file, one writer. A write takes well under a millisecond, so "written down first" costs
 * nobody any waiting.
 */
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { NetworkId } from '@stillmine/core/config'
import type { Balance, Reason } from '@stillmine/core/flow'
import type { ChangePapers } from '@stillmine/core/server'
import { FILE } from './settings.ts'

mkdirSync(dirname(FILE), { recursive: true })
const db = new DatabaseSync(FILE)
db.exec(`
  pragma journal_mode = wal;
  pragma synchronous = full;
  pragma busy_timeout = 5000;
  pragma secure_delete = on;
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
  create table if not exists spent (network text not null, at integer not null, units integer not null);
  create index if not exists spentat on spent (network, at);
`)
// Files made before changes had a price.
if (!db.prepare("select 1 from pragma_table_info('changes') where name = 'most'").get())
  db.exec('alter table changes add column most integer not null default 0')

export type JobState = 'taken' | 'sent' | 'happened' | 'refused' | 'already'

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
}

type Raw = Record<string, string | number | bigint | null>
const out = (r: Raw | undefined): Row | undefined =>
  r && {
    ...(Object.fromEntries(Object.entries(r).filter(([, v]) => v !== null)) as unknown as Row),
    approvals: JSON.parse(String(r.approvals)),
    public: r.public === 1,
    ...(r.reason && { reason: JSON.parse(String(r.reason)) }),
    ...(r.balances && { balances: JSON.parse(String(r.balances)) }),
  }

const jobPut = db.prepare(`insert or replace into jobs
  (network, id, guard, owner, kind, call, approvals, until, state, reason, public, carrier, envelope, hash, dies,
   block, balances, fee, made, changed)
  values ($network, $id, $guard, $owner, $kind, $call, $approvals, $until, $state, $reason, $public, $carrier,
   $envelope, $hash, $dies, $block, $balances, $fee, $made, $changed)`)
const jobGet = db.prepare('select * from jobs where network = ? and id = ?')
const jobsRunning = db.prepare("select * from jobs where network = ? and state in ('taken', 'sent')")
/** Only the owner's own key can put one here, so a stranger can't fill the list. One on its way counts too. */
const guardsOf = db.prepare(
  "select distinct guard from jobs where network = ? and owner = ? and kind = 'protect' and state <> 'refused'",
)
const jobsSafes = db.prepare(
  "select kind, call from jobs where network = ? and guard = ? and kind in ('protect', 'save', 'keep-only') and state in ('happened', 'already') order by made desc limit 8",
)
const jobsSince = db.prepare('select count(*) as n from jobs where network = ? and guard = ? and made > ?')

export const jobs = {
  save(r: Row) {
    jobPut.run({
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
    })
  },
  get: (network: NetworkId, id: string) => out(jobGet.get(network, id) as Raw | undefined),
  running: (network: NetworkId) => (jobsRunning.all(network) as Raw[]).map((r) => out(r) as Row),
  /** The calls that stored a safe, newest first. */
  storing: (network: NetworkId, guard: string) =>
    jobsSafes.all(network, guard) as { kind: string; call: string }[],
  /** Every guard this address has let move its coins. */
  guards: (network: NetworkId, owner: string) =>
    (guardsOf.all(network, owner) as { guard: string }[]).map((r) => r.guard),
  since: (network: NetworkId, guard: string, at: number) =>
    Number((jobsSince.get(network, guard, at) as Raw).n),
}

const guardPut = db.prepare('insert or ignore into guards values (?, ?, ?)')
const guardGet = db.prepare('select owner from guards where network = ? and guard = ?')
const openedPut = db.prepare('insert into opened values (?, ?, ?)')
const openedEach = db.prepare('select count(*) as n from opened where network = ? and visitor = ? and at > ?')
/** Coins, locks and renewals are counted beside new wallets, under names that start with their own word. */
const openedAll = db.prepare(
  "select count(*) as n from opened where network = ? and at > ? and substr(visitor, 1, instr(visitor, ' ')) = ?",
)

export const wallets = {
  /** Only what the guard itself says on Stellar. It never changes there, so neither does this. */
  protects: (network: NetworkId, guard: string, owner: string) => guardPut.run(network, guard, owner),
  ownerOf: (network: NetworkId, guard: string) =>
    (guardGet.get(network, guard) as { owner: string } | undefined)?.owner,
  opened: (network: NetworkId, visitor: string) => openedPut.run(network, visitor, Date.now()),
  openedSince: (network: NetworkId, visitor: string, at: number) => ({
    each: Number((openedEach.get(network, visitor, at) as Raw).n),
    all: Number((openedAll.get(network, at, visitor.slice(0, visitor.indexOf(' ') + 1)) as Raw).n),
  }),
}

const spentPut = db.prepare('insert into spent values (?, ?, ?)')
const spentSince = db.prepare('select coalesce(sum(units), 0) as n from spent where network = ? and at > ?')
const spentOld = db.prepare('delete from spent where at < ?')
const DAY = 86_400_000

/** What we paid for others, in XLM's smallest unit. */
export const spent = {
  add: (network: NetworkId, units: number | bigint) => {
    spentPut.run(network, Date.now(), units)
    spentOld.run(Date.now() - 2 * DAY)
  },
  today: (network: NetworkId) => BigInt((spentSince.get(network, Date.now() - DAY) as Raw).n as number),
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
const paperPut = db.prepare(
  `insert into papers values (?, ?, ?, ?, ?, ?, ?, ?, 'offered', ?)
   on conflict do update set state = 'offered', made = excluded.made where state <> 'waiting'`,
)
const paperState = db.prepare(
  "update papers set state = ? where network = ? and owner = ? and hash = ? and state <> 'dead'",
)
const papersOf = db.prepare(
  "select hash, number from papers where network = ? and owner = ? and state <> 'dead'",
)
const papersDue = db.prepare(
  "select * from papers where network = ? and kind = 'renewal' and state = 'waiting' and starts <= ?",
)
const papersWaiting = db.prepare(
  "select * from papers where network = ? and owner = ? and kind = 'renewal' and state = 'waiting' order by starts",
)
const paperLater = db.prepare('update papers set starts = ? where network = ? and owner = ? and hash = ?')
const papersOffered = db.prepare(
  "select distinct owner from papers where network = ? and state = 'offered' and made > ?",
)

const together = <T>(work: () => T): T => {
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
    together(() => {
      for (const p of list)
        paperPut.run(p.network, p.owner, p.hash, p.number, p.kind, p.starts, p.until, p.envelope, Date.now())
    }),
  /**
   * What the account says now: `agreed`, every hash among its signers, and `at`, its number. One whose number has
   * passed can never be used again. One it just hasn't agreed to stays as it is: a change may still be on its way.
   */
  settle: (network: NetworkId, owner: string, { agreed, at }: { agreed: string[]; at: bigint }) =>
    together(() => {
      for (const { hash, number } of papersOf.all(network, owner) as { hash: string; number: string }[])
        if (BigInt(number) <= at) paperState.run('dead', network, owner, hash)
        else if (agreed.includes(hash)) paperState.run('waiting', network, owner, hash)
    }),
  /** Renewals whose block has come, one for each address: the one its account's number reaches first. */
  due: (network: NetworkId, block: number) => {
    const all = papersDue.all(network, block) as unknown as Paper[]
    const first = new Map<string, Paper>()
    for (const p of all) {
      const before = first.get(p.owner)
      if (!before || BigInt(p.number) < BigInt(before.number)) first.set(p.owner, p)
    }
    return [...first.values()]
  },
  /** What still waits for this address, soonest first. Nothing in them is secret: anyone may send one when it's time. */
  waiting: (network: NetworkId, owner: string) => papersWaiting.all(network, owner) as unknown as Paper[],
  /** Not needed yet, or it didn't work: look again at this block. */
  later: (p: Paper, block: number) => paperLater.run(block, p.network, p.owner, p.hash),
  /** Whose are still undecided, for when we stopped in the middle. */
  undecided: (network: NetworkId, since: number) =>
    (papersOffered.all(network, since) as { owner: string }[]).map((r) => r.owner),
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
const changePut = db.prepare('insert or replace into changes values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
const changeGet = db.prepare('select * from changes where network = ? and id = ?')
const changesRunning = db.prepare("select * from changes where network = ? and state = 'running'")
const changesSince = db.prepare(
  `select coalesce(sum(most), 0) as n, coalesce(sum(case when guard = ? then most end), 0) as mine
   from changes where network = ? and made > ?`,
)
const changeOut = (r: Raw | undefined): ChangeRow | undefined =>
  r && {
    ...(r as unknown as ChangeRow),
    papers: r.papers ? JSON.parse(String(r.papers)) : undefined,
    reason: r.reason ? JSON.parse(String(r.reason)) : undefined,
  }

export const changes = {
  save: (r: ChangeRow) =>
    changePut.run(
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
  get: (network: NetworkId, id: string) => changeOut(changeGet.get(network, id) as Raw | undefined),
  running: (network: NetworkId) =>
    (changesRunning.all(network) as Raw[]).map((r) => changeOut(r) as ChangeRow),
  /** What was held back for changes since then. */
  since: (network: NetworkId, guard: string, at: number) => {
    const { n, mine } = changesSince.get(guard, network, at) as Raw
    return { each: Number(mine), all: Number(n) }
  },
}

export interface PermissionRow {
  contract: string
  to: string
  of: 'coin' | 'collection' | 'item'
  item?: string
}
const permissionPut = db.prepare('insert or replace into permissions values (?, ?, ?, ?, ?, ?, ?)')
const permissionsOf = db.prepare(
  'select contract, spender, kind, item from permissions where network = ? and owner = ?',
)
const permissionsOld = db.prepare('delete from permissions where network = ? and block < ?')
const readPut = db.prepare('insert or replace into read values (?, ?, ?)')
const readGet = db.prepare('select first, last from read where network = ?')

export const permissions = {
  save: (
    network: NetworkId,
    list: (PermissionRow & { from: string; block: number })[],
    read: { first: number; last: number },
  ) =>
    together(() => {
      for (const p of list) permissionPut.run(network, p.from, p.contract, p.to, p.of, p.item ?? '', p.block)
      readPut.run(network, read.first, read.last)
    }),
  of: (network: NetworkId, owner: string): PermissionRow[] =>
    (permissionsOf.all(network, owner) as Record<string, string>[]).map((r) => ({
      contract: r.contract as string,
      to: r.spender as string,
      of: r.kind as PermissionRow['of'],
      ...(r.item && { item: r.item }),
    })),
  /** The blocks we've read without a gap. */
  read: (network: NetworkId) => readGet.get(network) as { first: number; last: number } | undefined,
  forget: (network: NetworkId, before: number) => permissionsOld.run(network, before),
}

export const close = () => db.close()
