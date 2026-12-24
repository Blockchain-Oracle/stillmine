/**
 * Making a wallet: an address, the guard that protects it, then its old key switched off for good.
 *
 * It never trusts where it thinks it was. Every turn reads Stellar and does the next thing that's missing, so
 * closing the wallet halfway, or losing the network, only means carrying on. Loads Stellar's library.
 */
import { Keypair, type xdr } from '@stellar/stellar-sdk'
import {
  type AccountState,
  approval,
  asset,
  coinContract,
  type Grant,
  type GuardState,
  guardAddress,
  guardCalls,
  hostFunction,
  leaseEnd,
  liveSafe,
  lock,
  makeSafe,
  newSecret,
  notReady,
  opening,
  openSafe,
  readAccount,
  readGuard,
  renewals,
  type Stellar,
  safeValue,
  sealTo,
  unseal,
  withOldKey,
  withQuantumKey,
} from '../chain/index.ts'
import { fromHex, hex } from '../chain/value.ts'
import { BLOCKS, FIRST_COINS, type NetworkId, RENEWALS } from '../config/index.ts'
import type { Job, Reason } from '../flow/action.ts'
import { fingerprint, type KeyPair } from '../keys/derive.ts'
import type { OurServer } from '../server/index.ts'

export interface Keys {
  signing: KeyPair
  sealing: KeyPair
}

/** Kept on the device until the wallet is finished. Useless to anyone without the passkey. */
export interface Making {
  network: NetworkId
  owner: string
  guard: string
  /** The address's old key, sealed to the passkey. Forgotten once Stellar no longer accepts it. */
  old: string
  at: number
}

/** What's happening now, in the order the person sees it. */
export type Step = 'opening' | 'protecting' | 'done'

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
  guardAddress(stellar.network.factory, fingerprint(keys.signing.publicKey), 0, stellar.network.passphrase)

/** Nothing has happened on Stellar yet. Save what comes back before calling `finish`. */
export function begin(stellar: Stellar, keys: Keys, now: number): Making {
  const old = Keypair.random()
  const guard = guardOf(stellar, keys)
  return {
    network: stellar.network.id,
    owner: old.publicKey(),
    guard,
    old: hex(sealTo(keys.sealing.publicKey, old.rawSecretKey(), fingerprint(keys.signing.publicKey))),
    at: now,
  }
}

/** The wallet this passkey already has, on this network, if it was ever finished. */
export async function find(
  stellar: Stellar,
  keys: Keys,
): Promise<{ owner: string; guard: string } | undefined> {
  const guard = guardOf(stellar, keys)
  const state = await readGuard(stellar, guard)
  if (!state?.owner || !state.keys.includes(fingerprint(keys.signing.publicKey))) return undefined
  const account = await readAccount(stellar, state.owner)
  return account.oldKey === 0 ? { owner: state.owner, guard } : undefined
}

export async function finish(p: {
  stellar: Stellar
  server: OurServer
  keys: Keys
  making: Making
  step?: (s: Step) => void
}): Promise<void> {
  const { stellar, server, keys, making } = p
  const { network, owner, guard } = making
  const me = fingerprint(keys.signing.publicKey)
  const { passphrase } = stellar.network
  const grants: Grant[] = FIRST_COINS[network].map((id) => ({ coin: coinContract(id, passphrase) }))
  const oldKey = Keypair.fromRawEd25519Seed(unseal(fromHex(making.old), keys.sealing, me))

  let doing: 'nothing' | 'open' | 'protect' | 'lock' = 'nothing'
  let since = Date.now()
  let trouble: Reason | undefined
  /** Starts something once. Its failure is only believed if Stellar doesn't show the result. */
  const once = (what: typeof doing, work: () => Promise<Reason | undefined>) => {
    if (doing === what) return
    doing = what
    since = Date.now()
    void work().then(
      (reason) => {
        if (doing === what) trouble = reason
      },
      (e) => {
        if (doing === what) trouble = { code: 'busy', detail: String(e?.message ?? e) }
      },
    )
  }

  for (;;) {
    const [state, account] = await Promise.all([readGuard(stellar, guard), accountOf(stellar, owner)]).catch(
      () => [undefined, 'silent'] as const,
    )
    if (account === 'silent') {
      // No answer from Stellar isn't news.
    } else if (account?.oldKey === 0) {
      p.step?.('done')
      return
    } else if (!state || !account) {
      p.step?.('opening')
      once('open', async () => {
        const a = await server.open(network, { owner, first: me })
        return a.ok ? undefined : a.reason
      })
    } else if (!state.owner) {
      p.step?.('protecting')
      once('protect', async () => {
        const job = protect({ stellar, guard, owner, grants, keys, oldKey, state, account })
        return carried(server, job)
      })
    } else {
      p.step?.('protecting')
      if (state.owner !== owner)
        throw new Unfinished({ code: 'not-allowed', detail: 'This passkey already has a wallet' })
      once('lock', async () => {
        const papers = await agree({ stellar, guard, owner, grants, keys, oldKey, state, account })
        const a = await server.lock(network, { guard, ...papers })
        return a.ok ? undefined : a.reason
      })
    }
    if (trouble) throw new Unfinished(trouble)
    if (Date.now() - since > PATIENCE) throw new Unfinished({ code: 'busy' })
    await wait(PACE)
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

/** The guard learns whom it protects, may move the first coins, and keeps the sealed way back in. */
function protect({ stellar, guard, owner, grants, keys, oldKey, state, account }: Now): Job {
  const { passphrase, id: network } = stellar.network
  const secret = newSecret()
  const first = opening(owner, account.sequence + 1n, secret, passphrase)
  const reader = { key: fingerprint(keys.signing.publicKey), to: keys.sealing.publicKey }
  const calls = guardCalls(guard).protect({
    owner,
    grants,
    until: leaseEnd(state.block),
    safe: safeValue(makeSafe(first, secret, [reader])),
    to: keys.sealing.publicKey,
    others: [],
  })
  const until = state.block + BLOCKS.approval
  const mine = approval(guard, calls.guard, until)
  const theirs = approval(owner, calls.owner, until)
  const base64 = (x: xdr.HostFunction | xdr.SorobanAuthorizationEntry) => x.toXdr('base64')
  return {
    id: hex(crypto.getRandomValues(new Uint8Array(16))),
    network,
    call: base64(hostFunction(calls.guard)),
    approvals: [
      base64(withQuantumKey(mine, keys.signing, passphrase)),
      base64(withOldKey(theirs, oldKey, passphrase)),
    ],
    proof: { by: 'approval', who: guard, nonce: mine.nonce.toString(), until },
  }
}

async function carried(server: OurServer, job: Job): Promise<Reason | undefined> {
  let report = await server.hand(job)
  while (report.type === 'taken' || report.type === 'sent') {
    await wait(PACE)
    report = (await server.ask(job.network, job.id).catch(() => undefined)) ?? report
  }
  return report.type === 'refused' ? report.reason : undefined
}

/** Everything is read back from Stellar before the old key signs its last act. */
async function agree({ stellar, guard, owner, grants, keys, oldKey, state, account }: Now) {
  const { passphrase, id: network } = stellar.network
  const me = fingerprint(keys.signing.publicKey)
  const base = account.sequence + 1n
  const safe = state.safes[0]
  const found = safe && openSafe(safe, me, keys.sealing, passphrase)
  if (!found) throw new Error('The guard has no safe')
  const wrong = await notReady(stellar, {
    guard,
    owner,
    keys: [me],
    sealing: keys.sealing,
    grants,
    // The permissions must still stand when the first renewal comes, with a day to spare.
    until: state.block + BLOCKS.renewal + 17_280,
    opening: found.opening,
  })
  // The way back in must fit the number the account will really have.
  const fits = opening(owner, base, found.secret, passphrase)
  if (hex(fits.hash()) !== hex(found.opening.hash())) wrong.push('The opening is for another number')
  if (wrong.length) throw new Error(wrong.join('. '))

  const waiting = await renewals(stellar, { owner, guard, grants, base, block: state.block })
  if (waiting.length !== RENEWALS) throw new Error('Not every renewal is there')
  const off = lock({
    owner,
    number: base,
    renewals: waiting.map((r) => r.transaction),
    opening: found.opening,
    accept: FIRST_COINS[network].filter((id) => id !== 'native').map(asset),
    passphrase,
  })
  off.sign(oldKey)
  return { lock: off.toXdr(), renewals: waiting.map((r) => r.transaction.toXdr()) }
}

/** After the last step: the account agreed to exactly the four renewals and the way back in, and to no other key. */
export async function protectedNow(stellar: Stellar, owner: string, guard: string): Promise<boolean> {
  const [state, account] = await Promise.all([readGuard(stellar, guard), readAccount(stellar, owner)])
  return (
    state?.owner === owner &&
    account.oldKey === 0 &&
    account.signers.length === RENEWALS + 1 &&
    account.signers.every((s) => s.kind === 'approved') &&
    !!liveSafe(state.safes, account.signers)
  )
}
