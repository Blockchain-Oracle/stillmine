/**
 * The last look before the old key goes off for good. Everything is read back from Stellar itself, and the safe is
 * opened with nothing but the wallet's own key. One wrong answer and the old key stays on.
 */
import type { KeyPair } from '../keys/derive.ts'
import type { Fingerprints } from './change.ts'
import { type Grant, MOST } from './guard.ts'
import { openSafe, strongKey, WAYS } from './safe.ts'
import { readGuard, readPermissions, type Stellar } from './stellar.ts'
import { hex } from './value.ts'

export async function notReady(
  stellar: Stellar,
  p: {
    guard: string
    owner: string
    /** Fingerprints that must be on the list, and no others. The first is this device's. */
    keys: string[]
    /** Missing on our server. The device opened its own safe before it handed it over. */
    sealing?: KeyPair
    grants: Grant[]
    until: number
    ways: Fingerprints
  },
): Promise<string[]> {
  const wrong: string[] = []
  const coins = p.grants.flatMap((g) => ('coin' in g ? [g.coin] : []))
  const [state, allowed] = await Promise.all([
    readGuard(stellar, p.guard),
    readPermissions(stellar, coins, p.owner, p.guard),
  ])
  if (!state) return ['There is no guard']
  if (state.owner !== p.owner) wrong.push('The guard protects another address')
  if ([...state.keys].sort().join() !== [...p.keys].sort().join()) wrong.push('The guard has other keys')
  allowed.forEach((a, i) => {
    if (a.amount !== MOST || a.until < p.until) wrong.push(`The guard can't move ${coins[i]}`)
  })
  const id = hex(p.ways.first.hash())
  const safe = state.safes.find((s) => s.id === id)
  if (!safe) return [...wrong, 'The opening is not in the guard']
  if (!p.sealing) return wrong
  try {
    const found = openSafe(safe, p.keys[0] as string, p.sealing, stellar.network.passphrase)
    for (const way of WAYS) {
      const [one] = found.ways[way].operations
      const signer = one?.type === 'setOptions' ? one.signer : undefined
      const added = signer && 'ed25519PublicKey' in signer ? signer.ed25519PublicKey : undefined
      if (added !== strongKey(found.secret, way).publicKey()) wrong.push('An opening adds a key nobody has')
    }
    if (hex(found.ways.spare.hash()) !== hex(p.ways.spare.hash()))
      wrong.push('The spare opening is not in the guard')
  } catch {
    wrong.push('This device can’t open the safe')
  }
  return wrong
}
