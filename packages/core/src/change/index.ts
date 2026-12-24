/**
 * Changing a locked wallet: a device in or out, new words, a new coin, new permissions, or leaving.
 *
 * Its old key is off for good, so a change goes through a door agreed to earlier, and has to leave a new door behind.
 * Everything is signed before that door opens. The next door goes into the guard first, and only once Stellar shows it
 * there does our server get the rest: from then on this device isn't needed, and nobody can close the account behind a
 * door that isn't there. If our server is gone, or says a lot and does nothing, this device does the same steps alone.
 * If both are gone, any other key of the wallet can.
 */

import { pbkdf2 } from '@noble/hashes/pbkdf2.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { concatBytes } from '@noble/hashes/utils.js'
import { StrKey, type Transaction, xdr } from '@stellar/stellar-sdk'
import { outsiders, takeBack } from '../bring/look.ts'
import {
  type AccountState,
  accepts,
  approval,
  asset,
  carry,
  closing,
  coinContract,
  type During,
  does,
  dryRun,
  findWay,
  type Grant,
  type GuardState,
  guardCalls,
  handOver,
  LIMITS,
  liveSafe,
  makeSafe,
  type NewKey,
  nextSecret,
  openings,
  openSafe,
  permits,
  readAccount,
  readGuard,
  readPermissions,
  readReaders,
  readSafe,
  renewals,
  room,
  type Safe,
  type Stellar,
  safeValue,
  sealTo,
  send,
  signedFor,
  strongKeys,
  type Tree,
  toJob,
  type Way,
  withQuantumKey,
} from '../chain/index.ts'
import { address, hex } from '../chain/value.ts'
import { BLOCKS, MOST_COINS, type NetworkId, PAPERS, TIME } from '../config/index.ts'
import type { Job } from '../flow/action.ts'
import { type Keys, nameOf, nameOfPublic, sign, verify } from '../keys/derive.ts'
import { Unfinished } from '../make/index.ts'
import { readAccount as readCoins } from '../read/index.ts'
import type { ChangePapers, OurServer } from '../server/index.ts'
import { type End, lacks, next, type Paper, type Parts } from './steps.ts'

export interface Locked {
  network: NetworkId
  owner: string
  guard: string
}

export type Want =
  /**
   * Every permission again, and four new renewals. Also what finishes a change that somebody left open, or shuts out
   * whoever used one, or calls off a goodbye. `heals` says which, for the words at the end. `off`: the goodbye's number.
   */
  | { kind: 'renew'; heals?: 'open' | 'loose' | 'leaving'; off?: string }
  /** Be able to receive one more coin. "CODE:ISSUER". */
  | { kind: 'coin'; coin: string }
  /**
   * Cut off devices, or old words. `keep`: every key the person saw and left alone. One that isn't in it joined behind
   * their back, maybe from the very device they lost, so it goes too. `was`: what `keys` were, if not devices.
   * `rest`: they asked for nothing else to stay, so a key only this device knows about goes as well.
   */
  | { kind: 'remove'; keys: string[]; keep: string[]; was?: 'words' | 'passkey'; rest?: boolean }
  /** The address goes to a normal key, and we have nothing to do with it anymore. */
  | { kind: 'leave'; to: string }

export type Step = 'reading' | 'storing' | 'opening' | 'changing' | 'done'

interface Asked {
  stellar: Stellar
  server: OurServer
  keys: Keys
  wallet: Locked
  /** Safes this device saw before. They're public, and a stolen device can push the live one out of the guard. */
  seen?: Safe[]
}

const PACE = 700
/** Nothing moved on Stellar for this long, whatever our server says: this device takes over. */
const QUIET = 20_000
/** How long "done" waits for our server to take the new renewals. It goes on trying behind it. */
const HAND_IN = 6_000
/** With no progress for this long, it stops and says so. Our server may still finish it. */
const PATIENCE = 90_000
/** Someone else changing the same wallet can get in the way this often before we say so. */
const TIMES = 3
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
const stop = (code: Unfinished['reason']['code'], detail: string) => new Unfinished({ code, detail })

interface Seen {
  state: GuardState
  account: AccountState
  coins: string[]
  way: Way
  /** Permissions somebody gave to strangers while the account was open. */
  given: Awaited<ReturnType<typeof outsiders>>
}

async function see({ stellar, server, keys, wallet, seen = [] }: Asked): Promise<Seen> {
  const { passphrase } = stellar.network
  const [state, account, held] = await Promise.all([
    readGuard(stellar, wallet.guard),
    readAccount(stellar, wallet.owner),
    readCoins(stellar.network, wallet.owner),
  ])
  if (state?.owner !== wallet.owner) throw stop('not-allowed', 'no-guard')
  const me = nameOf(keys)
  if (!state.keys.includes(me)) throw stop('key-removed', 'not-listed')
  const coins = held.coins.map((c) => c.id)
  const look = (safes: Safe[]) => findWay(safes, account.signers, me, keys.sealing, passphrase)
  /** The one this device made itself, worked out again, for when it's in nobody's hands anymore. */
  const mine = () => {
    const place = { owner: wallet.owner, number: account.sequence, passphrase }
    const secret = nextSecret(keys.sealing, place, state.keys)
    const ways = openings(wallet.owner, account.sequence, secret, passphrase)
    return makeSafe(ways, secret, [{ key: me, to: keys.sealing.publicKey }])
  }
  const [others, given] = await Promise.all([
    look([...state.safes, ...seen]) ? [] : server.safes(wallet.network, wallet.guard).catch(() => []),
    strangers(stellar, server, wallet, coins),
  ])
  const way =
    look([...state.safes, ...seen]) ??
    look([...others.map((x) => readSafe(xdr.ScVal.fromXdr(x, 'base64'))), mine()])
  // A wallet that was never locked has none either.
  if (!way) throw stop('not-allowed', 'no-way-in')
  return { state, account, coins, way, given }
}

/** Who else may take its coins. Only an open account can have said so, so there should be nobody. */
const strangers = async (
  stellar: Stellar,
  server: OurServer,
  { network, owner, guard }: Locked,
  coins: string[],
) =>
  outsiders(stellar, owner, {
    guard,
    coins,
    // It has seen everything. Stellar's own log goes back a week, which is plenty for what happened just now.
    given: (await server.permissions(network, owner).catch(() => undefined))?.given ?? [],
  })

/**
 * How it stands, for a screen that only looks. `open`: a change was left unfinished, and any key can finish it.
 * `loose`: someone who shouldn't can still get in, because the change that shuts them out never ran.
 */
export async function standing(p: Asked): Promise<'fine' | 'open' | 'spare' | 'loose'> {
  const { state, account, way, given } = await see(p)
  if (way.at !== 'locked') return way.at
  const kept = state.safes.some((s) => s.id === way.safe.id)
  const known = Object.keys(way.safe.secrets).every((k) => state.keys.includes(k))
  return kept && known && shut(account) && !given.length ? 'fine' : 'loose'
}

/** What anyone can see about a wallet, with no key. */
export interface Health {
  /** By name, the first one made first. */
  keys: string[]
  /** `renews`: permission for a coin runs out soon, so the waiting renewals didn't do their work. */
  stands: 'fine' | 'open' | 'loose' | 'renews' | 'left'
  coins: { id: string; until: number }[]
  /** When the first of its permissions ends, as a time. Missing if it has none. */
  ends?: number
}

/** With this little left, somebody should look. The last renewal came 13 days before the end. */
const LATE = 10 * 86_400_000

export async function health(stellar: Stellar, server: OurServer, wallet: Locked): Promise<Health> {
  const { owner, guard } = wallet
  const [state, account, held] = await Promise.all([
    readGuard(stellar, guard),
    readAccount(stellar, owner),
    readCoins(stellar.network, owner),
  ])
  if (!state) throw stop('not-allowed', 'no-guard')
  const ids = held.coins.map((c) => c.id)
  const [now, given] = await Promise.all([
    readPermissions(
      stellar,
      ids.map((id) => coinContract(id, stellar.network.passphrase)),
      owner,
      guard,
    ),
    strangers(stellar, server, wallet, ids),
  ])
  const coins = ids.map((id, i) => ({ id, until: (now[i]?.amount ?? 0n) > 0n ? (now[i]?.until ?? 0) : 0 }))
  const first = Math.min(...coins.map((c) => c.until))
  const ends = first > state.block ? Date.now() + (first - state.block) * TIME.block : undefined
  const on = account.signers.filter((s) => s.weight > 0)
  const live = liveSafe(state.safes, on)
  const stands = on.some((s) => s.kind === 'key')
    ? account.thresholds.every((t) => t === 0)
      ? 'left'
      : 'open'
    : !live ||
        !Object.keys(live.secrets).every((k) => state.keys.includes(k)) ||
        !shut(account) ||
        given.length
      ? 'loose'
      : !ends || ends - Date.now() < LATE
        ? 'renews'
        : 'fine'
  return { keys: state.keys, stands, coins, ...(ends && { ends }) }
}

/** Whether Stellar shows what somebody wanted at `at`. */
export const achieved = (want: Want, h: Health, at: number) =>
  want.kind === 'leave'
    ? h.stands === 'left'
    : h.stands !== 'open' &&
      h.stands !== 'loose' &&
      (want.kind === 'remove'
        ? h.keys.every((k) => want.keep.includes(k) && !want.keys.includes(k))
        : want.kind === 'coin'
          ? h.coins.some((c) => c.id === want.coin && c.until > 0)
          : // A permission given after that ends later than one given before it could.
            (h.ends ?? 0) > at + (BLOCKS.lease - BLOCKS.approval * 2) * TIME.block)

/** Nothing can sign for it but papers it agreed to. */
const shut = (a: AccountState) =>
  a.oldKey === 0 &&
  a.thresholds.every((t, i) => t === LIMITS[i]) &&
  a.signers.length <= PAPERS &&
  a.signers.every((s) => s.kind === 'approved')

interface Asking extends Asked {
  want: Want
  /** `alone`: our server isn't doing it, so this device has to stay. */
  step?: (s: Step, alone?: boolean) => void
  /** Writes down which change this is, before anyone else is given it. */
  keep?: (id: string) => void | Promise<void>
  /** Only the proofs shorten this, to see in a minute what normally takes months. */
  every?: number
}

export async function change(p: Asking): Promise<void> {
  p.step?.('reading')
  let why: End | 'open' = 'open'
  let { want } = p
  for (let i = 0; i < TIMES; i++) {
    const seen = await see(p)
    const coins = want.kind === 'coin' && !seen.coins.includes(want.coin) ? 1 : 0
    const missing = lacks(seen.account, want.kind === 'leave' ? 1 : PAPERS, coins)
    if (missing > 0n) throw stop('too-little', missing.toString())
    if (want.kind === 'coin') {
      // Without our server, a coin that has a contract still works.
      const a = await p.server.coin(p.wallet.network, want.coin).catch(() => undefined)
      if (a && !a.ok) throw new Unfinished(a.reason)
    }
    const made = await papers({ ...p, want }, seen)
    await p.keep?.(made.parts.id)
    why = await run(p, made)
    if (why === 'over') {
      if (want.kind === 'leave' || !(await strangers(p.stellar, p.server, p.wallet, seen.coins)).length)
        return p.step?.('done')
      // Whoever was cut off used the moment it was open to let someone take coins later. One more takes that back.
      want = { kind: 'renew' }
      why = 'strangers'
      continue
    }
    if (why === 'too-little') throw stop('too-little', '')
    // Someone else's hand was in it. Everything is read and signed again, from where Stellar says it stands now.
  }
  throw stop('busy', why)
}

interface Made {
  papers: ChangePapers
  parts: Parts
  /** What stores the next safe, and that safe's name. Missing when someone's leaving. */
  store?: { tree: Tree; id: string }
  secret: Uint8Array
}

const paper = (transaction: Transaction): Paper => ({ transaction, hash: hex(transaction.hash()) })

/** Everything this change will ever need, signed. Nothing has happened yet when this comes back. */
async function papers(p: Asking, { state, account, coins, way, given }: Seen): Promise<Made> {
  const { stellar, keys, wallet, want } = p
  const { passphrase } = stellar.network
  const { owner, guard } = wallet
  const { secret, ways } = way
  const me = nameOf(keys)
  if (want.kind === 'remove' && want.keys.includes(me)) throw stop('not-allowed', 'yourself')
  // Stellar has no way to put an address's own first key back this way: it would stay open.
  if (want.kind === 'leave' && want.to === owner) throw stop('not-allowed', 'old-key')

  const during: During = { owner, ways, secret, account, passphrase }
  const contracts = coins.map((id) => coinContract(id, passphrase))
  const now = await readPermissions(stellar, contracts, owner, guard)
  const strong = strongKeys(secret).map((k) => hex(k.rawPublicKey()))
  const base = room(during).closing
  const whole = (
    middle: Transaction[],
    close: Transaction,
    after: string[],
    { waiting = [], releases = [] }: { waiting?: Transaction[]; releases?: string[] } = {},
  ) => {
    const opening = way.at === 'locked' ? ways.first : undefined
    const spare = way.at === 'open' ? undefined : ways.spare
    const parts: Parts = {
      id: hex(close.hash()),
      ...(opening && { opening: paper(opening) }),
      ...(spare && { spare: paper(spare) }),
      middle: middle.map((t, i) => ({
        ...paper(t),
        ...(releases.length > 0 && i >= middle.length - 2 && { releases: true }),
      })),
      closing: paper(close),
      renewals: waiting.map(paper),
      strong,
      after,
      leaves: want.kind === 'leave',
      releases,
    }
    const papers: ChangePapers = {
      guard,
      ...(opening && { opening: opening.toXdr() }),
      ...(spare && { spare: spare.toXdr() }),
      middle: middle.map((t) => t.toXdr()),
      closing: close.toXdr(),
      renewals: waiting.map((t) => t.toXdr()),
    }
    return { papers, parts, secret }
  }

  const calls = guardCalls(guard)
  // What a stranger was allowed goes first. One that can't be taken back is only on a coin this address doesn't have.
  const ends = given.filter((g) => !g.stays).map((g) => takeBack(owner, g, state.block))
  const inOrder = (list: Tree[], from = 0) =>
    Promise.all(list.map((call, i) => does(stellar, { ...during, call, at: from + i })))

  if (want.kind === 'leave') {
    const live = contracts.filter((_, i) => (now[i]?.amount ?? 0n) > 0n)
    const release = calls.release(
      owner,
      live.map((coin) => ({ coin })),
    )
    // Twice, under two numbers. Nobody may leave while our guard can still move their coins.
    const middle = await inOrder([...ends, ...(live.length ? [release, release] : [])])
    const to = hex(StrKey.decodeEd25519PublicKey(want.to))
    return whole(middle, handOver({ ...during, to: want.to }), [to], { releases: live })
  }

  const adds = want.kind === 'coin' && !coins.includes(want.coin) ? want.coin : undefined
  if (adds && coins.length >= MOST_COINS) throw stop('not-allowed', 'too-many-coins')
  const all = adds ? [...contracts, coinContract(adds, passphrase)] : contracts
  const permit = { owner, guard, grants: all.map((coin): Grant => ({ coin })), block: state.block }
  // Cutting someone off has nothing in the middle: they may be racing us, and every block counts.
  const gives = want.kind !== 'remove'
  const middle = gives ? await inOrder(ends) : []
  if (adds) middle.push(accepts({ ...during, at: middle.length, coin: asset(adds) }))
  if (gives) middle.push(await permits(stellar, { ...during, ...permit, at: middle.length }))

  const stays = (k: string) =>
    want.kind !== 'remove' || k === me || (want.keep.includes(k) && !want.keys.includes(k))
  const stay = state.keys.filter(stays)
  const [readers, waiting] = await Promise.all([
    readReaders(stellar, guard, stay),
    renewals(stellar, {
      ...permit,
      base,
      every: p.every,
      // Opening the account kills every renewal that waited. The new ones start in time for the permissions that
      // stand now, even if giving them again fails.
      first:
        Math.min(...now.map((x) => (x.amount > 0n ? x.until : gives ? Number.POSITIVE_INFINITY : 0))) -
        (BLOCKS.lease - BLOCKS.renewal),
    }),
  ])
  const fresh = nextSecret(keys.sealing, { owner, number: base, passphrase }, stay)
  const nextWays = openings(owner, base, fresh, passphrase)
  const safe = makeSafe(nextWays, fresh, readers)
  // The guard keeps the one named here and what came after it. Ours, unless somebody pushed it out.
  const from = state.safes.find((s) => s.id === way.safe.id) ?? (state.safes[0] as Safe)
  // If they're off the list already, only the door they know is left to change.
  const tree =
    stay.length < state.keys.length
      ? calls.keepOnly(stay, from.id, safeValue(safe))
      : calls.save(from.id, safeValue(safe))
  const signed = waiting.map((r) => r.transaction)
  const close = closing({ ...during, renewals: signed, next: nextWays })
  const after = [...signed, nextWays.first, nextWays.spare].map((t) => hex(t.hash()))
  return { ...whole(middle, close, after, { waiting: signed }), store: { tree, id: safe.id } }
}

/** A call only the guard's own key has to agree to. */
function approved(stellar: Stellar, guard: string, keys: Keys, tree: Tree, block: number) {
  const a = approval(guard, tree, block + BLOCKS.approval)
  const signed = withQuantumKey(a, keys, stellar.network.passphrase)
  return { job: toJob(stellar, a, [signed]), signed }
}

/**
 * The new renewals, for our server to keep. What it reads can be a few seconds behind, so it's asked again for a while.
 * Without them the wallet still works, but its owner has to renew it by hand when Home says so.
 */
async function handIn({ server, wallet }: Asking, papers: ChangePapers) {
  for (let i = 0; i < 8; i++, await wait(1_000 * i))
    if ((await server.change(wallet.network, papers).catch(() => undefined))?.ok) return
}

/** Only what Stellar shows counts. Our server's word is only used to go on sooner, never to wait longer. */
async function run(p: Asking, made: Made): Promise<End | 'open'> {
  const { stellar, server, keys, wallet, step } = p
  const { network, owner, guard } = wallet
  const { parts, store: safe } = made
  const sent = new Set<string>()
  let job: Job | undefined
  let handed = false
  /** Our server said yes, so this device may go. */
  let taken = false
  /** Nobody else is working on it. */
  let alone = false
  let moved = Date.now()
  let last = ''
  let open = false
  for (;;) {
    const [account, state, left] = await Promise.all([
      readAccount(stellar, owner).catch(() => undefined),
      readGuard(stellar, guard).catch(() => undefined),
      parts.releases.length
        ? readPermissions(stellar, parts.releases, owner, guard).catch(() => undefined)
        : [],
    ])
    if (account && state && left) {
      const stored = !safe || state.safes.some((s) => s.id === safe.id)
      const released = left.every((x) => x.amount === 0n)
      const n = next(parts, account, { stored, released, sent, alone })
      open = account.signers.some((s) => parts.strong.includes(s.id))
      if (n.do === 'stop') {
        // Our server missed it, so it doesn't have the new renewals yet.
        if (n.why === 'over' && alone && made.papers.renewals.length)
          await Promise.race([handIn(p, made.papers), wait(HAND_IN)])
        return n.why
      }
      const now = `${n.do} ${'as' in n ? n.as : ''} ${account.sequence}`
      if (now !== last) moved = Date.now()
      last = now
      if (!alone && Date.now() - moved > QUIET) alone = true
      step?.(open ? 'changing' : taken || alone ? 'opening' : 'storing', alone)

      if (!alone && !stored && safe) {
        const asked = !!job
        job ??= approved(stellar, guard, keys, safe.tree, state.block).job
        const report = await (asked ? server.ask(network, job.id) : server.hand(job)).catch(() => undefined)
        const no = report?.type === 'refused' ? report.reason.code : undefined
        // The guard said no, most likely because something changed in the same moment. Signed again, it may not.
        if (no && no !== 'busy' && no !== 'limit') return 'overtaken'
        alone = !!no
      } else if (!alone && !handed) {
        handed = true
        const a = await server.change(network, made.papers).catch(() => undefined)
        taken = !!a?.ok
        // "Busy" can be another change to this wallet. If it is, something is about to move.
        alone = !a || (!a.ok && a.reason.code !== 'busy')
      } else if (!alone) {
        alone = (await server.changed(network, parts.id).catch(() => undefined))?.state === 'stopped'
      }

      if (alone && n.do === 'store') await store(p, made, account, state.block)
      if (alone && n.do === 'send') {
        // Once it's open there's no way back, so the guard is asked first whether it will take the next safe.
        if (n.as === 'opening' && !stored && !(await wouldStore(p, made, state.block))) return 'overtaken'
        if (n.as === 'middle') sent.add(n.paper.hash)
        await send(stellar, signedFor(n.paper.transaction, account)).catch(() => undefined)
      }
    }
    if (Date.now() - moved > PATIENCE) throw stop('busy', open ? 'open' : 'not-started')
    await wait(PACE)
  }
}

const wouldStore = async ({ stellar, keys, wallet }: Asking, { store }: Made, block: number) =>
  !store ||
  dryRun(stellar, wallet.owner, store.tree, [
    approved(stellar, wallet.guard, keys, store.tree, block).signed,
  ]).then(
    () => true,
    () => false,
  )

/** Without our server the open account carries it, and pays. Numbers between the opening and the first step are free. */
async function store({ stellar, keys, wallet }: Asking, made: Made, account: AccountState, block: number) {
  if (!made.store) return
  const { signed } = approved(stellar, wallet.guard, keys, made.store.tree, block)
  const on = (id: string) => account.signers.some((s) => s.id === id)
  const key = strongKeys(made.secret).find((k) => on(hex(k.rawPublicKey())))
  if (!key) return
  await carry(stellar, key, account.sequence + 1n, made.store.tree, [signed], 60, wallet.owner)
    .then((t) => send(stellar, t))
    .catch(() => undefined)
}

/** What a new device shows the one that lets it in. All of it is public. */
export type DeviceCode = NewKey

/** The guard it joins, and the key its secrets go to. Its own signing key is what signs this. */
const joins = (guard: string, to: Uint8Array) => concatBytes(address(guard).toXdr(), sha256(to))

/** A key's own yes to joining a guard. */
export const deviceCode = (keys: Keys, guard: string): DeviceCode => ({
  key: keys.signing.publicKey,
  to: keys.sealing.publicKey,
  proof: sign(joins(guard, keys.sealing.publicKey), keys.signing, 'belong'),
})

/**
 * Twelve letters both devices show. They change if either key does. Slow on purpose: someone who got hold of the link
 * would have to find another device with the same letters while two people are looking at them.
 */
export const letters = (guard: string, code: DeviceCode) =>
  hex(pbkdf2(sha256, nameOfPublic(code.key, code.to), guard, { c: 50_000, dkLen: 6 })).replace(
    /(.{4})(?=.)/g,
    '$1 ',
  )

/** Another device, or backup words. Needs no opening: the new key only gets to read what the others can. */
export async function addKey(p: Asked & { add: DeviceCode }): Promise<void> {
  const { stellar, server, keys, wallet, add } = p
  const { guard, network } = wallet
  const { passphrase } = stellar.network
  const name = nameOfPublic(add.key, add.to)
  if (!verify(add.proof, joins(guard, add.to), add.key, 'belong')) throw stop('not-allowed', 'no-proof')
  const me = nameOf(keys)
  let renewed = false
  for (let i = 0; i < TIMES + 2; i++) {
    const { state } = await see(p)
    if (state.keys.includes(name)) return
    let secrets: Record<string, Uint8Array>
    try {
      secrets = Object.fromEntries(
        state.safes.map((s) => [
          s.id,
          sealTo(add.to, openSafe(s, me, keys.sealing, passphrase).secret, s.id),
        ]),
      )
    } catch (e) {
      // The guard wants one for each safe, and somebody stored one we can't read. A change replaces it.
      if (renewed) throw e
      renewed = true
      await change({ ...p, want: { kind: 'renew' } })
      continue
    }
    const { job } = approved(stellar, guard, keys, guardCalls(guard).addKey(add, secrets), state.block)
    let report = await server.hand(job)
    while (report.type === 'taken' || report.type === 'sent') {
      await wait(PACE)
      report = (await server.ask(network, job.id).catch(() => undefined)) ?? report
    }
    // Another change can store a new safe in the same moment. Then this one missed it, and goes again.
    if (report.type === 'refused' && i >= TIMES - 1) throw new Unfinished(report.reason)
    await wait(PACE)
  }
  throw stop('busy', 'not-added')
}

export * from './pair.ts'
export { asLeft, type End, lacks, next, type Paper, type Parts } from './steps.ts'
