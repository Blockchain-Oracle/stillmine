/**
 * Making a wallet: an address, the guard that protects it, then its old key switched off for good.
 *
 * It never trusts where it thinks it was. Every turn reads Stellar and does the next thing that's missing, so
 * closing the wallet halfway, or losing the network, only means carrying on. Loads Stellar's library.
 */
import { sha256 } from '@noble/hashes/sha2.js'
import { Keypair, scValToNative, type Transaction, xdr } from '@stellar/stellar-sdk'
import { clean, type Found, isClean, look, type Permission, permissionId, standing } from '../bring/index.ts'
import {
  type AccountState,
  type Approval,
  approval,
  asOwner,
  asset,
  block,
  coinContract,
  draft,
  factories,
  type Fingerprints,
  firstSecret,
  type Grant,
  type GuardState,
  guardAddress,
  guardCalls,
  heldKey,
  LIMITS,
  leaseEnd,
  liveSafe,
  lock,
  MOST,
  makeSafe,
  notReady,
  type OldKey,
  ofOwner,
  openings,
  openSafe,
  readAccount,
  readCall,
  readGuard,
  readListed,
  readPermissions,
  renewals,
  type Safe,
  type Stellar,
  safeValue,
  sealTo,
  send,
  type Tree,
  toJob,
  unseal,
  WAYS,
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
  THEIRS,
  TIME,
} from '../config/index.ts'
import type { Job, Reason } from '../flow/action.ts'
import { firstSeed, type Keys, nameOf } from '../keys/derive.ts'
import type { OurServer } from '../server/index.ts'
import type { Handed } from './handed.ts'

export type { Handed, Print } from './handed.ts'

/** Kept on the device until the wallet is finished. Useless to anyone without the passkey. */
export interface Making {
  network: NetworkId
  owner: string
  guard: string
  /**
   * The address's old key, sealed to the passkey. Forgotten once Stellar no longer accepts it. Missing when it never
   * left their own wallet, which is `by`.
   */
  old?: string
  by?: Theirs
  /** How many times that wallet will ask them, as we said before they agreed. */
  yesses?: number
  at: number
  /** An address they already had, and what they saw and agreed to. */
  brought?: Agreed
  /** Something handed over can still land until this moment, whatever this device hears. Nothing is undone before. */
  ends?: number
}

/** The wallet an address came from, on this device. */
export interface Theirs {
  id: string
  name: string
  /** On their phone, reached through our server: the number our server knows that connection by. Only this device has it. */
  phone?: string
  /** What opens it, when it's an app on this same phone. */
  link?: string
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

export const guardOf = (stellar: Stellar, keys: Keys, factory = stellar.network.factory) =>
  guardAddress(factory, nameOf(keys), 0, stellar.network.passphrase)

/** Nothing has happened on Stellar yet. Save what comes back before calling `finish`. */
export function begin(
  stellar: Stellar,
  keys: Keys,
  now: number,
  brought?: Agreed & ({ secret: Uint8Array } | { owner: string; by: Theirs; yesses?: number }),
): Making {
  const kept = brought && { coins: brought.coins, stays: brought.stays, leave: brought.leave }
  const { id: network } = stellar.network
  if (brought && 'by' in brought)
    return {
      network,
      owner: brought.owner,
      guard: guardOf(stellar, keys),
      by: brought.by,
      yesses: brought.yesses,
      at: now,
      brought: kept,
    }
  const seed = brought ? Uint8Array.from(brought.secret) : firstSeed(keys.sealing, stellar.network.passphrase)
  const old = Keypair.fromRawEd25519Seed(seed)
  return {
    network,
    owner: old.publicKey(),
    guard: guardOf(stellar, keys),
    old: hex(sealTo(keys.sealing.publicKey, old.rawSecretKey(), nameOf(keys))),
    at: now,
    ...(kept && { brought: kept }),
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
    [
      ...factories(stellar.network).map((at) => guardOf(stellar, keys, at)),
      ...(await readListed(stellar, me)),
    ].map(async (guard) => {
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

/** Everything the new key has to do itself, or what it did beforehand. */
type Hands = Keys | Handed
const isHere = (keys: Hands): keys is Keys => 'signing' in keys
/** On our server, when what was handed over doesn't fit anymore. The device makes it again, with its passkey. */
const here = (keys: Hands): Keys => {
  if (isHere(keys)) return keys
  throw new Unfinished({ code: 'not-allowed', detail: 'come-back' })
}
const nameIn = (keys: Hands) => (isHere(keys) ? nameOf(keys) : keys.me)

/** What came of it. `still`: permissions given in the very last moment. Missing when that couldn't be read. */
export interface Finished {
  still?: Permission[]
}

export async function finish(p: {
  stellar: Stellar
  server: Pick<OurServer, 'hand' | 'ask' | 'open' | 'tidy' | 'allow' | 'lock' | 'coin' | 'permissions'>
  keys: Hands
  making: Making
  step?: (s: Step) => void
  /** Writes down `ends`. Nothing is handed over before that's done. */
  keep?: (m: Making) => void | Promise<void>
  /** Their own wallet, for an address whose key never left it. */
  theirs?: OldKey
}): Promise<Finished> {
  const { stellar, server, keys, making } = p
  const { network, owner, guard, brought } = making
  const me = nameIn(keys)
  const { passphrase } = stellar.network
  const coins = brought?.coins ?? FIRST_COINS[network]
  const grants: Grant[] = coins.map((id) => ({ coin: coinContract(id, passphrase) }))
  const its = oldKeyOf(p)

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
  /** While their own wallet is asking, nothing is late. */
  let asking = false
  const oldKey: OldKey = {
    ...its,
    sign: async (make, why) => {
      asking = true
      try {
        const signed = await its.sign(make, why)
        // Whatever comes next, this one can land until then. Permission and the switch say so themselves, as they're handed over.
        if (why === 'clean' || why === 'end')
          await p.keep?.({ ...making, ends: Date.now() + (its.theirs ? THEIRS.life : LOCK_LIFE) })
        return signed
      } finally {
        asking = false
        since = Date.now()
      }
    },
  }
  /** The end of the last thing that was handed over. Tidying up has ends of its own, which are over once it's done. */
  let firm = making.ends ?? 0
  const ends = async (at: number) => {
    firm = at
    await p.keep?.({ ...making, ends: at })
  }
  /** Hands over a job. Its approval is public until it ends, so it can still happen after we stop listening. */
  const hand = (what: string, job: (now: Now) => Job, now: Now) =>
    once(what, async () => {
      const its = job(now)
      await ends(Date.now() + (BLOCKS.approval + 2) * TIME.block)
      return carried(server, its)
    })
  /** The same yes from their own wallet: a transaction of the address itself, which our server pays for. */
  const allow = (what: string, say: (now: Now) => Order, now: Now) =>
    once(what, async () => {
      const signed = await oldKey.sign(() => permission(now, say), 'allow')
      await ends(Date.now() + THEIRS.life)
      const a = await server.allow(network, { guard, allow: signed.toXdr() })
      return a.ok ? undefined : a.reason
    })
  const open = async () => {
    const a = await server.open(network, { owner, first: me })
    return a.ok ? undefined : a.reason
  }

  const tidies = async (signed: Transaction) => {
    const a = await server.tidy(network, { guard, tidy: signed.toXdr() })
    // One that didn't work is found again by the next look.
    if (!a.ok && a.reason.code !== 'busy') throw new Unfinished(a.reason)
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
      // Anyone can make a coin's contract, so nobody is asked for that in their own wallet.
      if (oldKey.theirs)
        for (const c of found.coins.filter((x) => x.bare)) {
          const a = await server.coin(network, c.id)
          if (!a.ok) throw new Unfinished(a.reason)
          c.bare = false
        }
      // The extras are tried once. One that never works must not hold up the rest.
      await clean(stellar, oldKey, found, extras ? { waiting: found.waiting, pools } : {}, 'clean', tidies)
      // It comes back when Stellar has decided about every one of them, so none can still land.
      await ends(firm)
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
        if (oldKey.theirs) allow('protect', protects, now)
        else hand('protect', protect, now)
      } else if (stands === undefined) {
        // No answer. Ask again.
      } else if (!stands) {
        // Started long ago, or with other coins. The old key gives the same guard its permissions again.
        p.step?.('protecting')
        if (oldKey.theirs) allow('renew', (n) => ({ theirs: renews(n) }), now)
        else hand('renew', renewAgain, now)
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
            const papers = await agree(now, ways, accept, async () => {
              if (!brought) return
              const found = await see()
              asAgreed(found, brought, passphrase)
              if (!isClean(found)) throw new Unfinished({ code: 'busy', detail: 'Something new came up' })
            })
            lockEnds = Date.now() + (oldKey.theirs ? THEIRS.life : LOCK_LIFE)
            await ends(lockEnds)
            const a = await server.lock(network, { guard, ...papers })
            return a.ok ? undefined : a.reason
          })
        }
      }
    }
    if (!asking && Date.now() - since > PATIENCE && Date.now() > lockEnds)
      throw new Unfinished(trouble ?? { code: 'busy' })
    await wait(PACE)
  }
}

/** The address's old key: the one they typed, unsealed, or the one in their own wallet. */
function oldKeyOf({ keys, making, theirs }: { keys?: Hands; making: Making; theirs?: OldKey }): OldKey {
  if (making.old && keys)
    return heldKey(Keypair.fromRawEd25519Seed(unseal(fromHex(making.old), here(keys).sealing, nameIn(keys))))
  if (theirs?.address === making.owner) return theirs
  throw new Unfinished({ code: 'not-allowed', detail: 'their-wallet' })
}

/** Something that wasn't there when they said yes. They get to see it first. */
function asAgreed(found: Found, { coins, stays }: Agreed, passphrase: string) {
  const stop = (detail: string) => new Unfinished({ code: 'not-allowed', detail })
  if (found.stop) throw stop(found.stop)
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
  /** Only needed when the old key is sealed to it. */
  keys?: Keys
  making: Making
  theirs?: OldKey
  /** Pays for it. Without one, or when it can't, the address pays that speck itself: stopping always works. */
  server?: Pick<OurServer, 'tidy'>
}): Promise<'undone' | 'off' | 'too-early'> {
  const { stellar, making, server } = p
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
  for (let round = 0; ; round++) {
    const left = await answered(async () =>
      standing(stellar, owner, given, contracts, await block(stellar), sure),
    )
    if (!left.length) return 'undone'
    if (round === 3) throw new Unfinished({ code: 'busy', detail: 'A permission is still there' })
    const oldKey = oldKeyOf(p)
    const sends = async (signed: Transaction) => {
      const tidy = { guard, tidy: signed.toXdr() }
      const a = await server?.tidy(making.network, tidy).catch(() => undefined)
      return a?.ok ? undefined : send(stellar, signed)
    }
    await answered(() =>
      clean(stellar, oldKey, { offers: [], coins: [], permissions: left }, {}, 'undo', sends),
    )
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

export interface Now {
  stellar: Stellar
  guard: string
  owner: string
  grants: Grant[]
  keys: Hands
  /** Missing for what the new key does alone. */
  oldKey?: OldKey
  state: GuardState
  account: AccountState
}

type Mine = Pick<Now, 'stellar' | 'owner' | 'keys'>
/** The way back in, for the number the account will have once it's locked. The same every time it's asked. */
function firstWays({ stellar, owner, keys }: Mine, base: bigint) {
  const { passphrase } = stellar.network
  const secret = firstSecret(here(keys).sealing, { owner, number: base, passphrase })
  return { secret, ways: openings(owner, base, secret, passphrase) }
}

/** Sealed for this wallet's own key. */
export function newSafe(now: Mine, base: bigint): Safe {
  const { secret, ways } = firstWays(now, base)
  const { sealing } = here(now.keys)
  return makeSafe(ways, secret, [{ key: nameIn(now.keys), to: sealing.publicKey }])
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
export function firstOrder(
  { guard, owner, grants, keys }: Pick<Now, 'guard' | 'owner' | 'grants' | 'keys'>,
  safe: Safe,
  block: number,
): { mine: Tree; theirs: Tree } {
  const { signing, sealing } = here(keys)
  const calls = guardCalls(guard).protect({
    owner,
    grants,
    until: leaseEnd(block),
    safe: safeValue(safe),
    me: { key: sha256(signing.publicKey), to: sealing.publicKey },
    others: [],
  })
  return { mine: calls.guard, theirs: calls.owner }
}
interface Order {
  mine?: Tree
  theirs: Tree
  /** The new key's yes, when it was given beforehand. */
  signed?: xdr.SorobanAuthorizationEntry
}
function protects(now: Now): Order {
  const { keys, owner, grants, account, state, oldKey } = now
  // A transaction of the address's own uses up one of its numbers.
  const base = account.sequence + (oldKey?.theirs ? 2n : 1n)
  if (isHere(keys)) return firstOrder(now, newSafe(now, base), state.block)
  const order = keys.ready.find((r) => r.base === base.toString())?.order
  if (!order) throw new Unfinished({ code: 'not-allowed', detail: 'come-back' })
  const signed = xdr.SorobanAuthorizationEntry.fromXdr(order, 'base64')
  const { function: f } = signed.rootInvocation
  if (f.type !== 'sorobanAuthorizedFunctionTypeContractFn') throw new Error('Not an order')
  const mine = readCall(xdr.HostFunction.hostFunctionTypeInvokeContract(f.value))
  const until = Number(scValToNative(mine.args[2] as xdr.ScVal))
  return { mine, theirs: ofOwner(mine, { owner, grants, until }), signed }
}
const protect = (now: Now): Job => job(now, protects(now))
const renews = ({ guard, owner, grants, state }: Now): Tree =>
  guardCalls(guard).renew(owner, grants, leaseEnd(state.block))

/**
 * For the address's own wallet to sign: it comes from the address itself, so signing it is the address's yes. The new
 * key's yes is already inside. Read again each time it's made, as it may be a while since the last one.
 */
async function permission(before: Now, say: (now: Now) => Order): Promise<Transaction> {
  const { stellar, guard, owner, keys } = before
  const [state, account] = await Promise.all([readGuard(stellar, guard), readAccount(stellar, owner)])
  const now = { ...before, state: state ?? before.state, account }
  const { mine, theirs, signed } = say(now)
  const byNew =
    signed ??
    (mine &&
      withQuantumKey(
        approval(guard, mine, now.state.block + THEIRS.blocks),
        here(keys),
        stellar.network.passphrase,
      ))
  const approved = [...(byNew ? [byNew] : []), asOwner(theirs)]
  return draft(stellar, owner, account.sequence + 1n, mine ?? theirs, approved, THEIRS.seconds)
}

/** The guard keeps the safe it has until the next change, so nothing is lost if this doesn't arrive. */
export const saveAgain = (now: Now, base: bigint): Job =>
  job(now, {
    mine: guardCalls(now.guard).save((now.state.safes[0] as Safe).id, safeValue(newSafe(now, base))),
  })

const renewAgain = (now: Now): Job => job(now, { theirs: renews(now) })

/** A call to the guard, approved by the new key, by the old one when it's here, or by both. */
function job(
  { stellar, guard, owner, keys, oldKey, state }: Now,
  { mine, theirs }: { mine?: Tree; theirs?: Tree },
): Job {
  const { passphrase } = stellar.network
  const until = state.block + BLOCKS.approval
  const byNew = mine && approval(guard, mine, until)
  const held = oldKey && 'key' in oldKey ? (oldKey.key as Keypair) : undefined
  const byOld = theirs && held && approval(owner, theirs, until)
  return toJob(stellar, (byNew ?? byOld) as Approval, [
    byNew && withQuantumKey(byNew, here(keys), passphrase),
    byOld && withOldKey(byOld, held, passphrase),
  ])
}

export async function carried(
  server: Pick<OurServer, 'hand' | 'ask'>,
  job: Job,
): Promise<Reason | undefined> {
  let report = await server.hand(job)
  while (report.type === 'taken' || report.type === 'sent') {
    await wait(PACE)
    report = (await server.ask(job.network, job.id).catch(() => undefined)) ?? report
  }
  return report.type === 'refused' ? report.reason : undefined
}

/** The stored way back in that fits the number the account will really have once it's locked. */
export function wayBack({
  stellar,
  owner,
  keys,
  state,
  account,
}: Pick<Now, 'stellar' | 'owner' | 'keys' | 'state' | 'account'>): Fingerprints | undefined {
  const { passphrase } = stellar.network
  if (!isHere(keys)) {
    const its = keys.ready.find((r) => r.base === (account.sequence + 1n).toString())
    if (!its || !state.safes.some((s) => s.id === its.first)) return undefined
    return { first: { hash: () => fromHex(its.first) }, spare: { hash: () => fromHex(its.spare) } }
  }
  const me = nameOf(keys)
  for (const safe of state.safes) {
    const found = openSafe(safe, me, keys.sealing, passphrase)
    const fits = openings(owner, account.sequence + 1n, found.secret, passphrase)
    if (WAYS.every((w) => hex(fits[w].hash()) === hex(found.ways[w].hash()))) return found.ways
  }
  return undefined
}

/**
 * Everything is read back from Stellar before the old key signs its last act. In their own wallet it can wait a while and
 * be made again, so `still` looks once more at what they agreed to. The one that comes back brings its own renewals: an
 * earlier one may still have been open there.
 */
async function agree(
  now: Now & { oldKey: OldKey },
  ways: Fingerprints,
  accept: string[],
  still: () => Promise<void>,
) {
  const made = new Map<string, string[]>()
  const signed = await now.oldKey.sign(async () => {
    if (made.size) await still()
    const last = await lastAct(now, ways, accept)
    made.set(hex(last.lock.hash()), last.renewals)
    return last.lock
  }, 'off')
  return { lock: signed.toXdr(), renewals: made.get(hex(signed.hash())) ?? [] }
}
async function lastAct(
  { stellar, guard, owner, grants, keys, oldKey, state, account }: Now & { oldKey: OldKey },
  ways: Fingerprints,
  accept: string[],
) {
  const base = account.sequence + 1n
  const wrong = await notReady(stellar, {
    guard,
    owner,
    keys: [nameIn(keys)],
    ...(isHere(keys) && { sealing: keys.sealing }),
    grants,
    // The permissions must still stand when the first renewal comes.
    until: lasts(state.block),
    ways,
  })
  if (wrong.length) throw new Error(wrong.join('. '))

  const waiting = await renewals(stellar, { owner, guard, grants, base, block: state.block })
  if (waiting.length !== RENEWALS) throw new Error('Not every renewal is there')
  const off = lock({
    ...(oldKey.theirs && { seconds: THEIRS.seconds }),
    owner,
    number: base,
    renewals: waiting.map((r) => r.transaction),
    ways,
    accept: accept.map(asset),
    passphrase: stellar.network.passphrase,
  })
  return { lock: off, renewals: waiting.map((r) => r.transaction.toXdr()) }
}

/**
 * After the last step: the old key counts for nothing, and the account agreed to four renewals, two ways back in and
 * nothing else, one of which the guard has. The limits are what keeps a renewal from doing more than renew.
 */
export async function protectedNow(stellar: Stellar, owner: string, guard: string): Promise<boolean> {
  const [state, account] = await Promise.all([readGuard(stellar, guard), readAccount(stellar, owner)])
  return (
    state?.owner === owner &&
    account.oldKey === 0 &&
    account.thresholds.every((t, i) => t === LIMITS[i]) &&
    account.signers.length === PAPERS &&
    account.signers.every((s) => s.kind === 'approved') &&
    account.signers.filter((s) => s.weight >= LIMITS[2]).length === PAPERS - RENEWALS &&
    !!liveSafe(state.safes, account.signers)
  )
}
