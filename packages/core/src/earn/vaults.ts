/**
 * Somebody else's vaults, and what a person has in them. From Stellar itself, in one question: what lies in the vault,
 * what its maker says is out working, and how many shares there are.
 */
import { type Network, VAULTS, type VaultAt, type VaultId } from '../config/index.ts'
import type { Plain } from '../read/plain.ts'
import { type Named, readRecords, record } from '../read/records.ts'
import { type Pool, readPool } from './read.ts'

export interface Vault {
  id: VaultId
  coin: string
  /** Everything everybody has in it, and what of that can come out at this moment. */
  all: bigint
  free: bigint
  /** Its maker can stop it. */
  open: boolean
  /** What one whole share is worth, in the vault's coin. */
  share: number
  /** Theirs: the shares, which only change when they do something, and what comes out for them now. */
  shares: bigint
  mine: bigint
  /** What it keeps of money that goes in, and of money that comes out. Parts of one. */
  keeps?: number
  /** It gives nothing back before this second, because they put something in a moment ago. */
  from?: number
}

/** What shares are worth, exactly as the vault itself counts it. */
export const worthOf = (shares: bigint, k: { all: bigint; supply: bigint; offset: number }) =>
  (shares * (k.all + 1n)) / (k.supply + 10n ** BigInt(k.offset))

type Says = (contract: string, ...name: Named[]) => Plain
/** The records it takes to know one, and what they say together. */
interface Reads {
  needs: (v: VaultAt, guard?: string) => string[]
  is: (says: Says, v: VaultAt, guard?: string) => Omit<Vault, 'id' | 'coin'> | undefined
}
const balance = (contract: string, who: string) => record(contract, ['Balance', { who }])
/** Counted by the coin's own contract, where that's Stellar's. */
const lies = (said: Plain) =>
  said && typeof said === 'object' && 'amount' in said ? BigInt(said.amount as bigint) : 0n

interface Kept {
  DeployedAssets: bigint
  TotalSupply: bigint
  VirtualDecimalsOffset: number
  Paused: boolean
}
const upshift: Reads = {
  needs: (v, guard) => [record(v.at), balance(v.is, v.at), ...(guard ? [balance(v.at, guard)] : [])],
  is(says, v, guard) {
    const kept = says(v.at) as unknown as Kept | undefined
    if (!kept) return undefined
    const free = lies(says(v.is, 'Balance', { who: v.at }))
    const all = free + kept.DeployedAssets
    const held = guard && says(v.at, 'Balance', { who: guard })
    const shares = typeof held === 'bigint' ? held : 0n
    const count = { all, supply: kept.TotalSupply, offset: kept.VirtualDecimalsOffset }
    return {
      ...{ all, free, open: !kept.Paused, shares, mine: worthOf(shares, count) },
      share: Number(worthOf(10n ** BigInt(7 + count.offset), count)) / 1e7,
    }
  },
}

/** Noether's pot keeps each number by itself. What it promised to traders stays inside. */
const COUNTS = [
  'TotalUsdc',
  'TotalFees',
  'UnrealizedPnl',
  'TotalNoeCirculating',
  'ReservedPayout',
  'ShortfallReserve',
]
/** Seconds it gives nothing back after money came in, when it says nothing else. */
const WAITS = 1_800n
interface Its {
  Paused?: boolean
  /** Hundredths of a percent. */
  DepositFeeBps?: number
  WithdrawFeeBps?: number
  WithdrawCooldownSecs?: bigint
}
const noether: Reads = {
  needs: (v, guard) => [
    ...[record(v.at), balance(v.is, v.at), ...COUNTS.map((c) => record(v.at, [c]))],
    ...(guard && v.shares ? [balance(v.shares, guard), record(v.at, ['LastDepositTs', { who: guard }])] : []),
  ],
  is(says, v, guard) {
    const its = says(v.at) as Its | undefined
    const [usdc, fees, won, supply, promised, owed] = COUNTS.map((c) => {
      const n = says(v.at, c)
      return typeof n === 'bigint' ? n : 0n
    }) as [bigint, bigint, bigint, bigint, bigint, bigint]
    if (!its || !supply) return undefined
    const all = usdc + fees - won > 0n ? usdc + fees - won : 0n
    const shares = guard && v.shares ? lies(says(v.shares, 'Balance', { who: guard })) : 0n
    const keeps = BigInt(its.WithdrawFeeBps ?? 0)
    const before = (shares * all) / supply
    const last = guard && says(v.at, 'LastDepositTs', { who: guard })
    const left = lies(says(v.is, 'Balance', { who: v.at })) - promised - owed
    return {
      ...{ all, free: left > 0n ? left : 0n, open: !its.Paused, shares },
      ...{ mine: before - (before * keeps) / 10_000n, share: Number(all) / Number(supply) },
      keeps: Math.max(Number(keeps), its.DepositFeeBps ?? 0) / 10_000,
      ...(shares > 0n &&
        typeof last === 'bigint' && { from: Number(last + (its.WithdrawCooldownSecs ?? WAITS)) }),
    }
  },
}
const readsOf = (id: VaultId) => (id === 'pot' ? noether : upshift)

const same = (a: Plain, b: Named): boolean =>
  Array.isArray(a) && Array.isArray(b)
    ? a.length === b.length && a.every((x, i) => same(x, b[i] as Named))
    : a === (typeof b === 'object' && 'who' in b ? b.who : b)

/** `guard`: whose shares are looked at. */
export async function readVaults(network: Network, guard?: string, signal?: AbortSignal): Promise<Vault[]> {
  const its = Object.entries(VAULTS[network.id] ?? {}) as [VaultId, VaultAt][]
  if (!its.length) return []
  const { records } = await readRecords(
    network,
    its.flatMap(([id, v]) => readsOf(id).needs(v, guard)),
    signal,
  )
  const says: Says = (contract, ...name) =>
    records.find((r) => r.contract === contract && (name.length ? same(r.name, name) : r.name === undefined))
      ?.says
  return its.flatMap(([id, v]) => {
    const now = readsOf(id).is(says, v, guard)
    return now ? [{ id, coin: v.coin, ...now }] : []
  })
}

/** All of theirs that's lent to somebody or that they owe, in the pool and in the vaults. Both, or it says it can't be read. */
export async function readLent(network: Network, guard: string, signal?: AbortSignal): Promise<Pool> {
  const [pool, vaults] = await Promise.all([
    readPool(network, guard, signal),
    readVaults(network, guard, signal),
  ])
  return { ...pool, vaults }
}
