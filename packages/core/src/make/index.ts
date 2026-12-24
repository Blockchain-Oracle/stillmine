/**
 * Making a wallet: an address, the guard that protects it, then its old key switched off for good.
 *
 * It never trusts where it thinks it was. Every turn reads Stellar and does the next thing that's missing, so
 * closing the wallet halfway, or losing the network, only means carrying on. Loads Stellar's library.
 */
import { sha256 } from '@noble/hashes/sha2.js'
import { Keypair } from '@stellar/stellar-sdk'
import { clean, type Found, isClean, look, type Permission, permissionId, standing } from '../bring/index.ts'
import {
  type AccountState,
  type Approval,
  approval,
  asset,
  block,
  coinContract,
  firstSecret,
  type Grant,
  type GuardState,
  guardAddress,
  guardCalls,
  leaseEnd,
  liveSafe,
  lock,
  MOST,
  makeSafe,
  notReady,
  openings,
  openSafe,
  readAccount,
  readGuard,
  readListed,
  readPermissions,
  renewals,
  type Safe,
  type Stellar,
  safeValue,
  sealTo,
  type Tree,
  toJob,
  unseal,
  WAYS,
  type Ways,
  withOldKey,
  withQuantumKey,
} from '../chain/index.ts'
import { fromHex, hex } from '../chain/value.ts'
import {
  BLOCKS,
  FINISHES,
  FIRST_COINS,
  LOCK_LIFE,
  type NetworkId,
  PAPERS,
  RENEWALS,
  TIME,
} from '../config/index.ts'
import type { Job, Reason } from '../flow/action.ts'
import { firstSeed, type Keys, nameOf } from '../keys/derive.ts'
import type { OurServer } from '../server/index.ts'

/** Kept on the device until the wallet is finished. Useless to anyone without the passkey. */
export interface Making {
  network: NetworkId
  owner: string
  guard: string
  /** The address's old key, sealed to the passkey. Forgotten once Stellar no longer accepts it. */
  old: string
  at: number
  /** An address they already had, and what they saw and agreed to. */
  brought?: Agreed
  /** Something handed over can still land until this moment, whatever this device hears. Nothing is undone before. */
  ends?: number
}

export interface Agreed {
  /** Every coin the guard will look after, dollars included if they wanted them. */
  coins: string[]
  /** Permissions on their coins that can't be taken back. */
  stays: string[]
  /** Trading pools to take their money out of. */
  leave: string[]
}

/** What's happening now, in the order the person sees it. Only an address they already had needs cleaning. */
export type Step = 'cleaning' | 'opening' | 'protecting' | 'locking' | 'done'

export class Unfinished extends Error {
  override name = 'Unfinished'
  reason: Reason
  constructor(reason: Reason) {
    super(reason.detail ?? reason.code)
    this.reason = reason
  }
}

const PACE = 600
/** With no progress for this long, it stops and offers to continue. */
const PATIENCE = 60_000
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

export const guardOf = (stellar: Stellar, keys: Keys) =>
  guardAddress(stellar.network.factory, nameOf(keys), 0, stellar.network.passphrase)

/** Nothing has happened on Stellar yet. Save what comes back before calling `finish`. */
export function begin(
  stellar: Stellar,
  keys: Keys,
  now: number,
  brought?: Agreed & { secret: Uint8Array },
): Making {
  const seed = brought ? Uint8Array.from(brought.secret) : firstSeed(keys.sealing, stellar.network.passphrase)
  const old = Keypair.fromRawEd25519Seed(seed)
  return {
    network: stellar.network.id,
    owner: old.publicKey(),
    guard: guardOf(stellar, keys),
    old: hex(sealTo(keys.sealing.publicKey, old.rawSecretKey(), nameOf(keys))),
    at: now,
    ...(brought && {
      brought: { coins: brought.coins, stays: brought.stays, leave: brought.leave },
    }),
  }
}

/** What's on a new address its owner opens with money of their own. Nothing until the first payment is there. */
export async function deposited(stellar: Stellar, owner: string): Promise<Deposit | undefined> {
  const account = await accountOf(stellar, owner)
  return account && { units: account.xlm, missing: shortOf(account) }
}
export interface Deposit {
  /** All of these are smallest units of XLM. */
  units: bigint
  missing: bigint
}
const shortOf = ({ xlm }: AccountState) => (xlm < FINISHES ? FINISHES - xlm : 0n)

/** One this key started here and never finished, though its address already has money. It can be finished from here. */
export async function halfMade(stellar: Stellar, keys: Keys): Promise<Making | undefined> {
  const making = begin(stellar, keys, Date.now())
  return (await accountOf(stellar, making.owner))?.oldKey ? making : undefined
}

/**
 * The wallet this key opens, on this network: the one it made, or one it was added to later. Asked of Stellar alone, so
 * it works on a new device with our server off. `done`: its old key is off, and by us. `alone`: it has no other key.
 */
export async function find(
  stellar: Stellar,
  keys: Keys,
): Promise<{ owner: string; guard: string; done: boolean; alone: boolean } | undefined> {
  const me = nameOf(keys)
  const all = await Promise.all(
    [guardOf(stellar, keys), ...(await readListed(stellar, me))].map(async (guard) => {
      const state = await readGuard(stellar, guard)
      if (!state?.owner || !state.keys.includes(me)) return undefined
      const { oldKey, signers } = await readAccount(stellar, state.owner)
      // A change that isn't finished leaves the spare or a one-time key, and it's still a finished wallet.
      const ours = !!liveSafe(state.safes, signers) || signers.some((s) => s.kind === 'approved')
      return { owner: state.owner, guard, done: oldKey === 0 && ours, alone: state.keys.length === 1 }
    }),
  )
  return all.find((w) => w?.done) ?? all.find((w) => !!w)
}

/** What came of it. `still`: permissions given in the very last moment. Missing when that couldn't be read. */
export interface Finished {
  still?: Permission[]
}

export async function finish(p: {
  stellar: Stellar
  server: OurServer
  keys: Keys
  making: Making
  step?: (s: Step) => void
  /** Writes down `ends`. Nothing is handed over before that's done. */
  keep?: (m: Making) => void | Promise<void>
}): Promise<Finished> {
  const { stellar, server, keys, making } = p
  const { network, owner, guard, brought } = making
  const me = nameOf(keys)
  const { passphrase } = stellar.network
  const coins = brought?.coins ?? FIRST_COINS[network]
  const grants: Grant[] = coins.map((id) => ({ coin: coinContract(id, passphrase) }))
  const oldKey = Keypair.fromRawEd25519Seed(unseal(fromHex(making.old), keys.sealing, me))

  let doing = ''
  let since = Date.now()
  let trouble: Reason | undefined
  /** The old key's last act can still land until then. Before that, silence means nothing. */
  let lockEnds = 0
  /** Starts something once. Its failure is only believed if Stellar still doesn't show the result a turn later. */
  const once = (what: string, work: () => Promise<Reason | undefined>) => {
    if (doing === what) {
      if (trouble && (trouble.code !== 'busy' || Date.now() > lockEnds)) throw new Unfinished(trouble)
      return
    }
    doing = what
    trouble = undefined
    since = Date.now()
    const over = (reason?: Reason) => {
      if (doing === what) trouble = reason
    }
    void work().then(over, (e) =>
      over(e instanceof Unfinished ? e.reason : { code: 'busy', detail: String(e?.message ?? e) }),
    )
  }
  const ends = async (at: number) => p.keep?.({ ...making, ends: at })
  /** Hands over a job. Its approval is public until it ends, so it can still happen after we stop listening. */
  const hand = (what: string, job: (now: Now) => Job, now: Now) =>
    once(what, async () => {
      await ends(Date.now() + (BLOCKS.approval + 2) * TIME.block)
      return carried(server, job(now))
    })
  const open = async () => {
    const a = await server.open(network, { owner, first: me })
    return a.ok ? undefined : a.reason
  }

  const see = async () =>
    look(stellar, owner, { known: await server.permissions(network, owner), mine: guard })
  /** What an address they already had needs first. Asked again right before the last step, in case it was used. */
  let accept: string[] = coins.filter((id) => id !== 'native')
  let extras = true
  const inOrder = async (seen?: Found) => {
    for (let round = 0; ; round++) {
      const found = (round === 0 && seen) || (await see())
      asAgreed(found, brought as Agreed, passphrase)
      const pools = found.pools.filter((x) => brought?.leave.includes(x.id))
      const more = extras && (pools.length > 0 || found.waiting.some((w) => w.ready))
      if (isClean(found) && !more) {
        const held = found.coins.map((c) => c.id)
        accept = found.dollars === 'fits' ? coins.filter((id) => !held.includes(id)) : []
        return
      }
      if (round === 3) throw new Unfinished({ code: 'busy', detail: 'It can’t be put in order' })
      p.step?.('cleaning')
      // The extras are tried once. One that never works must not hold up the rest.
      await clean(stellar, oldKey, found, extras ? { waiting: found.waiting, pools } : {})
      extras = false
      since = Date.now()
    }
  }
  let ready = !brought
  // Reading takes a few seconds, and so does making the guard. They can happen at the same time.
  const early = brought ? answered(see).catch(() => undefined) : undefined

  for (;;) {
    const [state, account] = await Promise.all([readGuard(stellar, guard), accountOf(stellar, owner)]).catch(
      () => [undefined, 'silent'] as const,
    )
    if (account === 'silent') {
      // No answer from Stellar isn't news.
    } else if (account?.oldKey === 0) {
      if (state?.owner !== owner) throw new Unfinished({ code: 'not-allowed', detail: 'off' })
      if (liveSafe(state.safes, account.signers)) {
        const still = brought && (await see().catch(() => undefined))
        p.step?.('done')
        return still ? { still: still.permissions.filter((x) => !x.stays) } : {}
      }
      // The last thing the guard was told arrived late, and pushed out the safe that counts. It can be made again.
      const now = { stellar, guard, owner, grants, keys, oldKey, state, account }
      const id = hex(firstWays(now, account.sequence).ways.first.hash())
      if (!account.signers.some((x) => x.id === id))
        throw new Unfinished({ code: 'not-allowed', detail: 'off' })
      hand('save the live one', (n) => saveAgain(n, account.sequence), now)
    } else if (!brought && account && shortOf(account) > 0n) {
      throw new Unfinished({ code: 'too-little', detail: shortOf(account).toString() })
    } else if (!state || !account) {
      // Our server has to be able to do this before the address spends anything of its own.
      p.step?.(brought ? 'cleaning' : 'opening')
      once('open', open)
    } else if (state.owner && state.owner !== owner) {
      throw new Unfinished({ code: 'not-allowed', detail: 'has-wallet' })
    } else if (!ready) {
      p.step?.('cleaning')
      const seen = await early
      await answered(() => inOrder(seen))
      ready = true
    } else {
      const now = { stellar, guard, owner, grants, keys, oldKey, state, account }
      const stands = state.owner ? await permitted(now).catch(() => undefined) : false
      if (!state.owner) {
        p.step?.('protecting')
        hand('protect', protect, now)
      } else if (stands === undefined) {
        // No answer. Ask again.
      } else if (!stands) {
        // Started long ago, or with other coins. The old key gives the same guard its permissions again.
        p.step?.('protecting')
        hand('renew', renewAgain, now)
      } else {
        const ways = wayBack(now)
        if (!ways) {
          // The address was used somewhere else since, so its number moved on. A new way back in, for the new number.
          p.step?.('protecting')
          hand(`save ${account.sequence}`, (n) => saveAgain(n, account.sequence + 1n), now)
        } else {
          p.step?.('locking')
          once(`lock ${account.sequence}`, async () => {
            if (brought) {
              await answered(() => inOrder())
              // Putting it in order moves the number too. The next turn starts over from what Stellar says then.
              if ((await readAccount(stellar, owner)).sequence !== account.sequence) return undefined
            }
            const papers = await agree(now, ways, accept)
            lockEnds = Date.now() + LOCK_LIFE
            await ends(lockEnds)
            const a = await server.lock(network, { guard, ...papers })
            return a.ok ? undefined : a.reason
          })
        }
      }
    }
    if (Date.now() - since > PATIENCE && Date.now() > lockEnds)
      throw new Unfinished(trouble ?? { code: 'busy' })
    await wait(PACE)
  }
}

/** Something that wasn't there when they said yes. They get to see it first. */
function asAgreed(found: Found, { coins, stays }: Agreed, passphrase: string) {
  const stop = (detail: string) => new Unfinished({ code: 'not-allowed', detail })
  if (found.stop) throw stop(found.stop)
  if (found.missing > 0n) throw new Unfinished({ code: 'too-little', detail: found.missing.toString() })
  const held = found.coins.map((c) => c.id)
  const mine = held.map((id) => coinContract(id, passphrase))
  const fresh = found.permissions.filter(
    (x) => x.stays && x.stays !== 'stranger' && mine.includes(x.contract) && !stays.includes(permissionId(x)),
  )
  if (fresh.length || held.some((id) => !coins.includes(id))) throw stop('changed')
}

/**
 * Stops for good, and leaves the address as it was: with its old key on, and nothing allowed to our guard. Says "off"
 * when it's too late for that, and the wallet should be finished instead.
 */
export async function undo(p: {
  stellar: Stellar
  keys: Keys
  making: Making
}): Promise<'undone' | 'off' | 'too-early'> {
  const { stellar, keys, making } = p
  const { owner, guard } = making
  // Whatever was handed over can still land, so what Stellar shows now could change after we've looked.
  if (Date.now() < (making.ends ?? 0)) return 'too-early'
  const account = await accountOf(stellar, owner)
  if (!account) return 'undone'
  if (account.oldKey === 0) return 'off'
  const { passphrase } = stellar.network
  const coins = making.brought?.coins ?? FIRST_COINS[making.network]
  const contracts = new Map(coins.map((id) => [coinContract(id, passphrase), id.split(':')[0] ?? id]))
  const given = [...contracts.keys()].map((contract) => ({ contract, to: guard, of: 'coin' as const }))
  const sure = new Set(given.map(permissionId))
  const oldKey = Keypair.fromRawEd25519Seed(unseal(fromHex(making.old), keys.sealing, nameOf(keys)))
  for (let round = 0; ; round++) {
    const left = await answered(async () =>
      standing(stellar, owner, given, contracts, await block(stellar), sure),
    )
    if (!left.length) return 'undone'
    if (round === 3) throw new Unfinished({ code: 'busy', detail: 'A permission is still there' })
    await answered(() => clean(stellar, oldKey, { offers: [], coins: [], permissions: left }))
  }
}

/** A few tries: one lost answer shouldn't stop everything. */
async function answered<T>(work: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await work()
    } catch (e) {
      if (e instanceof Unfinished) throw e
      if (i === 3) throw new Unfinished({ code: 'busy', detail: String((e as Error)?.message ?? e) })
      await wait(PACE * 2 ** i)
    }
  }
}

const accountOf = (stellar: Stellar, owner: string) =>
  readAccount(stellar, owner).catch((e) => {
    if (e?.code === 404 || /not found/i.test(String(e?.message))) return undefined
    throw e
  })

interface Now {
  stellar: Stellar
  guard: string
  owner: string
  grants: Grant[]
  keys: Keys
  oldKey: Keypair
  state: GuardState
  account: AccountState
}

/** The way back in, for the number the account will have once it's locked. The same every time it's asked. */
function firstWays({ stellar, owner, keys }: Now, base: bigint) {
  const { passphrase } = stellar.network
  const secret = firstSecret(keys.sealing, { owner, number: base, passphrase })
  return { secret, ways: openings(owner, base, secret, passphrase) }
}

/** Sealed for this wallet's own key. */
function newSafe(now: Now, base: bigint) {
  const { secret, ways } = firstWays(now, base)
  return safeValue(makeSafe(ways, secret, [{ key: nameOf(now.keys), to: now.keys.sealing.publicKey }]))
}

/** The guard may move every coin, for long enough that the first renewal finds the permission still standing. */
async function permitted({ stellar, owner, guard, grants, state }: Now): Promise<boolean> {
  const coins = grants.flatMap((g) => ('coin' in g ? [g.coin] : []))
  const all = await readPermissions(stellar, coins, owner, guard)
  return all.every((x) => x.amount === MOST && x.until >= lasts(state.block))
}
/** With a day to spare. */
const lasts = (block: number) => block + BLOCKS.renewal + 17_280

/** The guard learns whom it protects, may move the coins, and keeps the sealed way back in. */
function protect(now: Now): Job {
  const { guard, owner, grants, keys, state } = now
  const calls = guardCalls(guard).protect({
    owner,
    grants,
    until: leaseEnd(state.block),
    safe: newSafe(now, now.account.sequence + 1n),
    me: { key: sha256(keys.signing.publicKey), to: keys.sealing.publicKey },
    others: [],
  })
  return job(now, { mine: calls.guard, theirs: calls.owner })
}

/** The guard keeps the safe it has until the next change, so nothing is lost if this doesn't arrive. */
const saveAgain = (now: Now, base: bigint): Job =>
  job(now, { mine: guardCalls(now.guard).save((now.state.safes[0] as Safe).id, newSafe(now, base)) })

const renewAgain = (now: Now): Job =>
  job(now, { theirs: guardCalls(now.guard).renew(now.owner, now.grants, leaseEnd(now.state.block)) })

/** A call to the guard, approved by the new key, by the old one, or by both. */
function job(
  { stellar, guard, owner, keys, oldKey, state }: Now,
  { mine, theirs }: { mine?: Tree; theirs?: Tree },
): Job {
  const { passphrase } = stellar.network
  const until = state.block + BLOCKS.approval
  const byNew = mine && approval(guard, mine, until)
  const byOld = theirs && approval(owner, theirs, until)
  return toJob(stellar, (byNew ?? byOld) as Approval, [
    byNew && withQuantumKey(byNew, keys, passphrase),
    byOld && withOldKey(byOld, oldKey, passphrase),
  ])
}

async function carried(server: OurServer, job: Job): Promise<Reason | undefined> {
  let report = await server.hand(job)
  while (report.type === 'taken' || report.type === 'sent') {
    await wait(PACE)
    report = (await server.ask(job.network, job.id).catch(() => undefined)) ?? report
  }
  return report.type === 'refused' ? report.reason : undefined
}

/** The stored way back in that fits the number the account will really have once it's locked. */
function wayBack({ stellar, owner, keys, state, account }: Now) {
  const { passphrase } = stellar.network
  const me = nameOf(keys)
  for (const safe of state.safes) {
    const found = openSafe(safe, me, keys.sealing, passphrase)
    const fits = openings(owner, account.sequence + 1n, found.secret, passphrase)
    if (WAYS.every((w) => hex(fits[w].hash()) === hex(found.ways[w].hash()))) return found.ways
  }
  return undefined
}

/** Everything is read back from Stellar before the old key signs its last act. */
async function agree(
  { stellar, guard, owner, grants, keys, oldKey, state, account }: Now,
  ways: Ways,
  accept: string[],
) {
  const base = account.sequence + 1n
  const wrong = await notReady(stellar, {
    guard,
    owner,
    keys: [nameOf(keys)],
    sealing: keys.sealing,
    grants,
    // The permissions must still stand when the first renewal comes.
    until: lasts(state.block),
    ways,
  })
  if (wrong.length) throw new Error(wrong.join('. '))

  const waiting = await renewals(stellar, { owner, guard, grants, base, block: state.block })
  if (waiting.length !== RENEWALS) throw new Error('Not every renewal is there')
  const off = lock({
    owner,
    number: base,
    renewals: waiting.map((r) => r.transaction),
    ways,
    accept: accept.map(asset),
    passphrase: stellar.network.passphrase,
  })
  off.sign(oldKey)
  return { lock: off.toXdr(), renewals: waiting.map((r) => r.transaction.toXdr()) }
}

/** After the last step: the account agreed to exactly the four renewals and the ways back in, and to no other key. */
export async function protectedNow(stellar: Stellar, owner: string, guard: string): Promise<boolean> {
  const [state, account] = await Promise.all([readGuard(stellar, guard), readAccount(stellar, owner)])
  return (
    state?.owner === owner &&
    account.oldKey === 0 &&
    account.signers.length === PAPERS &&
    account.signers.every((s) => s.kind === 'approved') &&
    !!liveSafe(state.safes, account.signers)
  )
}
