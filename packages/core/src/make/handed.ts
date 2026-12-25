/**
 * Switching an address from a phone. The phone stops our page while its owner is in their own wallet, so our server asks
 * that wallet for one yes after another. Whatever only the new key can do is done here first. The server gets what came
 * of it, and never the key, or the secret behind a way back in. Afterwards nothing it did is taken on trust.
 */
import { Transaction } from '@stellar/stellar-sdk'
import { asksOf, look, type Permission } from '../bring/index.ts'
import {
  type AccountState,
  approval,
  block,
  coinContract,
  type Grant,
  isRenewal,
  LIMITS,
  liveSafe,
  openSafe,
  readAccount,
  readGuard,
  type Stellar,
  withQuantumKey,
} from '../chain/index.ts'
import { hex } from '../chain/value.ts'
import { BLOCKS, PAPERS, RENEWALS, THEIRS } from '../config/index.ts'
import { type Keys, nameOf } from '../keys/derive.ts'
import type { OurServer } from '../server/index.ts'
import { carried, firstOrder, type Making, newSafe, saveAgain, Unfinished, wayBack } from './index.ts'

/** What this device agreed to, for one number the address may have in the end. The fingerprints are in hex. */
export interface Print {
  /** The address's number once its old key is off. */
  base: string
  first: string
  spare: string
}
export interface Handed {
  /** The new key's name. */
  me: string
  /** `order`: the guard's first one, signed by the new key. Missing when the guard already has it. */
  ready: (Print & { order?: string })[]
}

/**
 * Every transaction of the address takes one of its numbers, and the way back in is made for the last one. How many it
 * takes to put it in order can turn out differently, so there's an order for each of these.
 */
const MOST = 5

const grantsOf = ({ brought }: Making, passphrase: string): Grant[] =>
  (brought?.coins ?? []).map((id) => ({ coin: coinContract(id, passphrase) }))

/** Nothing when the old key is off already: then the new one can do the rest by itself. */
export async function prepare(p: {
  stellar: Stellar
  server: Pick<OurServer, 'hand' | 'ask' | 'permissions'>
  keys: Keys
  making: Making
}): Promise<Handed | undefined> {
  const { stellar, server, keys, making } = p
  const { owner, guard } = making
  const { passphrase } = stellar.network
  const [state, account] = await Promise.all([readGuard(stellar, guard), readAccount(stellar, owner)])
  if (account.oldKey === 0) return undefined
  const me = nameOf(keys)
  const mine = { stellar, owner, guard, keys, grants: grantsOf(making, passphrase) }
  /** Opened again the way it will be one day. One that this device can't open is never handed over. */
  const print = (base: bigint) => {
    const safe = newSafe(mine, base)
    const { first, spare } = openSafe(safe, me, keys.sealing, passphrase).ways
    return { safe, its: { base: base.toString(), first: hex(first.hash()), spare: hex(spare.hash()) } }
  }

  if (state?.owner === owner) {
    const now = { ...mine, state, account }
    const base = account.sequence + 1n
    // The address was used since, so the way back in that the guard has is for another number.
    const why = wayBack(now) ? undefined : await carried(server, saveAgain(now, base))
    if (why) throw new Unfinished(why)
    return { me, ready: [print(base).its] }
  }
  const last = Math.max(0, (making.yesses ?? 2) - 2)
  const tidies = last <= MOST - 2 ? last : await left(p)
  const from = Math.max(0, tidies - (MOST - 2))
  const at = state?.block ?? (await block(stellar))
  const ready = Array.from({ length: tidies + 2 - from }, (_, i) => {
    // One for the permission, and one for the switch itself.
    const { safe, its } = print(account.sequence + BigInt(from + i) + 2n)
    const order = approval(guard, firstOrder(mine, safe, at).mine, at + THEIRS.ahead)
    return { ...its, order: withQuantumKey(order, keys, passphrase).toXdr('base64') }
  })
  return { me, ready }
}

const seen = async ({ stellar, server, making }: Omit<Parameters<typeof prepare>[0], 'keys'>) =>
  look(stellar, making.owner, {
    known: await server.permissions(making.network, making.owner),
    mine: making.guard,
  })
/** What's still left to put in order, when some of it may be done. */
async function left(p: Parameters<typeof prepare>[0]) {
  const { tidy, ends } = asksOf(await seen(p), p.making.brought?.leave.length ?? 0)
  return tidy + ends
}

/**
 * What Stellar shows after our server was at it. `ours`: our guard has the address, and its owner agreed to our two ways
 * back in and to four renewals that are the very ones this device would have made, and to nothing else.
 */
export async function cameOut(p: {
  stellar: Stellar
  server: Pick<OurServer, 'renewals' | 'permissions' | 'hand' | 'ask'>
  making: Making
  prints: Print[]
}): Promise<{ how: 'ours'; still?: Permission[] } | { how: 'on' | 'not-ours' }> {
  const { stellar, server, making, prints } = p
  const { owner, guard, network } = making
  const { passphrase } = stellar.network
  const [state, account] = await Promise.all([readGuard(stellar, guard), readAccount(stellar, owner)])
  if (account.oldKey > 0) return { how: 'on' }
  const print = prints.find((x) => x.base === account.sequence.toString())
  if (!print || state?.owner !== owner || !liveSafe(state.safes, account.signers) || !shut(account))
    return { how: 'not-ours' }
  const base = account.sequence
  const agreed = new Set(account.signers.map((s) => s.id))
  const renewals = (await server.renewals(network, owner))
    .map((r) => new Transaction(r.envelope, passphrase))
    .filter((t) => agreed.has(hex(t.hash())))
    .sort((a, b) => Number(BigInt(a.sequence) - BigInt(b.sequence)))
  const its = { owner, guard, grants: grantsOf(making, passphrase), base }
  const starts = renewals.map((t) => t.ledgerBounds?.minLedger ?? 0)
  const inTime = starts.every((at, i) =>
    i ? at - (starts[i - 1] as number) === BLOCKS.renewal : at <= state.block + BLOCKS.renewal,
  )
  const mine =
    renewals.length === RENEWALS &&
    renewals.every((t, i) => BigInt(t.sequence) === base + BigInt(i + 1) && isRenewal(t, its))
  // A way in that isn't strong enough to bring a key back is no way in.
  const strong = new Set(account.signers.filter((s) => s.weight >= LIMITS[2]).map((s) => s.id))
  if (!mine || !inTime || !strong.has(print.first) || !strong.has(print.spare)) return { how: 'not-ours' }
  const found = await seen(p).catch(() => undefined)
  return { how: 'ours', ...(found && { still: found.permissions.filter((x) => !x.stays) }) }
}

/** No key can sign for it, only papers can, and there are as many as there should be. */
const shut = ({ thresholds, signers }: AccountState) =>
  signers.length === PAPERS &&
  signers.every((s) => s.kind === 'approved') &&
  thresholds.every((t, i) => t === LIMITS[i])
