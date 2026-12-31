/**
 * Where somebody's own small contract for a trade is. The same sum as in `chain/pocket.ts`, without the library that
 * needs: Home reads what's in it, and Activity knows its payments by it.
 */
import { sha256 } from '@noble/hashes/sha2.js'
import { bytesOf, contractFrom } from '../address.ts'
import { NETWORKS, type NetworkId, POCKETS } from '../config/index.ts'

const u32 = (...numbers: number[]) => {
  const all = new Uint8Array(numbers.length * 4)
  for (const [i, n] of numbers.entries()) new DataView(all.buffer).setUint32(i * 4, n)
  return all
}
const joined = (...parts: Uint8Array[]) => {
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) {
    all.set(p, at)
    at += p.length
  }
  return all
}
/** Stellar's own numbers for the kinds of things in here. */
const [ADDRESS, ACCOUNT, KEY, CONTRACT, OF_AN_ADDRESS, A_CONTRACT_ID] = [18, 0, 0, 1, 0, 8]

export function pocketAt(p: {
  pockets: string
  owner: string
  guard: string
  passphrase: string
  kind?: number
  number?: number
}): string {
  const salt = sha256(
    joined(
      ...[u32(ADDRESS, ACCOUNT, KEY), bytesOf(p.owner), u32(ADDRESS, CONTRACT), bytesOf(p.guard)],
      u32(p.kind ?? 0, p.number ?? 0),
    ),
  )
  const network = sha256(new TextEncoder().encode(p.passphrase))
  const all = joined(u32(A_CONTRACT_ID), network, u32(OF_AN_ADDRESS, CONTRACT), bytesOf(p.pockets), salt)
  return contractFrom(sha256(all))
}

/** Theirs on this network, whether or not it's been made. Nothing where there are none. */
export function pocketOn(network: NetworkId, who: { owner: string; guard: string }): string | undefined {
  const its = POCKETS[network]
  return its && pocketAt({ pockets: its.at, ...who, passphrase: NETWORKS[network].passphrase })
}
