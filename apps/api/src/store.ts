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
import { FILE } from './settings.ts'

mkdirSync(dirname(FILE), { recursive: true })
const db = new DatabaseSync(FILE)
db.exec(`
  pragma journal_mode = wal;
  pragma synchronous = full;
  pragma busy_timeout = 5000;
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
  create table if not exists wallets (
    network text not null, guard text not null, owner text not null, first text not null, made integer not null,
    primary key (network, guard)
  );
  create index if not exists byowner on wallets (network, owner);
  create table if not exists waiting (
    network text not null, owner text not null, number text not null, kind text not null,
    starts integer not null, until integer not null, envelope text not null, state text not null, made integer not null,
    primary key (network, owner, number, kind)
  );
  create table if not exists opened (network text not null, visitor text not null, at integer not null);
  create index if not exists openedat on opened (network, at);
`)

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
  since: (network: NetworkId, guard: string, at: number) =>
    Number((jobsSince.get(network, guard, at) as Raw).n),
}

export interface WalletRow {
  network: NetworkId
  guard: string
  owner: string
  first: string
}
const walletPut = db.prepare('insert or replace into wallets values (?, ?, ?, ?, ?)')
const walletGet = db.prepare('select * from wallets where network = ? and guard = ?')
const openedPut = db.prepare('insert into opened values (?, ?, ?)')
const openedEach = db.prepare('select count(*) as n from opened where network = ? and visitor = ? and at > ?')
const openedAll = db.prepare('select count(*) as n from opened where network = ? and at > ?')

export const wallets = {
  save: (w: WalletRow) => walletPut.run(w.network, w.guard, w.owner, w.first, Date.now()),
  get: (network: NetworkId, guard: string) =>
    walletGet.get(network, guard) as unknown as WalletRow | undefined,
  opened: (network: NetworkId, visitor: string) => openedPut.run(network, visitor, Date.now()),
  openedSince: (network: NetworkId, visitor: string, at: number) => ({
    each: Number((openedEach.get(network, visitor, at) as Raw).n),
    all: Number((openedAll.get(network, at) as Raw).n),
  }),
}

/** Transactions Stellar has already agreed to, waiting for their moment. No key is needed to send them. */
export interface Waiting {
  network: NetworkId
  owner: string
  number: string
  kind: 'renewal' | 'closing'
  starts: number
  until: number
  envelope: string
}
const waitingPut = db.prepare('insert or replace into waiting values (?, ?, ?, ?, ?, ?, ?, ?, ?)')
const waitingDrop = db.prepare(
  "update waiting set state = 'dead' where network = ? and owner = ? and state = 'waiting'",
)

export const waiting = {
  /** The new ones replace the old ones, which a change has just made useless. All or nothing. */
  replace(network: NetworkId, owner: string, list: Waiting[]) {
    db.exec('begin immediate')
    try {
      waitingDrop.run(network, owner)
      for (const w of list)
        waitingPut.run(
          w.network,
          w.owner,
          w.number,
          w.kind,
          w.starts,
          w.until,
          w.envelope,
          'waiting',
          Date.now(),
        )
      db.exec('commit')
    } catch (e) {
      db.exec('rollback')
      throw e
    }
  },
}

export const close = () => db.close()
