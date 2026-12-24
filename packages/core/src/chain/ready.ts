/**
 * The last look before the old key goes off for good. Everything is read back from Stellar itself, and the safe is
 * opened with nothing but the wallet's own key. One wrong answer and the old key stays on.
 */
import type { Transaction } from '@stellar/stellar-sdk'
import type { KeyPair } from '../keys/derive.ts'
import { type Grant, MOST } from './guard.ts'
import { openSafe, strongKey } from './safe.ts'
import { readGuard, readPermission, type Stellar } from './stellar.ts'

export async function notReady(
  stellar: Stellar,
  p: {
    guard: string
    owner: string
    /** Fingerprints that must be on the list, and no others. The first is this device's. */
    keys: string[]
    sealing: KeyPair
    grants: Grant[]
    until: number
    opening: Transaction
  },
): Promise<string[]> {
  const wrong: string[] = []
  const coins = p.grants.flatMap((g) => ('coin' in g ? [g.coin] : []))
  const [state, ...allowed] = await Promise.all([
    readGuard(stellar, p.guard),
    ...coins.map((c) => readPermission(stellar, c, p.owner, p.guard)),
  ])
  if (!state) return ['There is no guard']
  if (state.owner !== p.owner) wrong.push('The guard protects another address')
  if ([...state.keys].sort().join() !== [...p.keys].sort().join()) wrong.push('The guard has other keys')
  allowed.forEach((a, i) => {
    if (a.amount !== MOST || a.until < p.until) wrong.push(`The guard can't move ${coins[i]}`)
  })
  const id = p.opening.hash().reduce((s, b) => s + b.toString(16).padStart(2, '0'), '')
  const safe = state.safes.find((s) => s.id === id)
  if (!safe) return [...wrong, 'The opening is not in the guard']
  try {
    const found = openSafe(safe, p.keys[0] as string, p.sealing, stellar.network.passphrase)
    const [first] = found.opening.operations
    const signer = first?.type === 'setOptions' ? first.signer : undefined
    const added = signer && 'ed25519PublicKey' in signer ? signer.ed25519PublicKey : undefined
    if (added !== strongKey(found.secret).publicKey()) wrong.push('The opening adds a key nobody has')
  } catch {
    wrong.push('This device can’t open the safe')
  }
  return wrong
}
