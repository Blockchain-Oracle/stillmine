/** The runner's own accounts, all from one secret. None of them pays for anybody's wallet, so neither waits for the other. */
import { hkdf } from '@noble/hashes/hkdf.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { Keypair } from '@stellar/stellar-sdk'

export interface RunnerKeys {
  /** Keeps the prices of our market on Testnet, and owns what stands in it. */
  market: Keypair
  /** Makes the coins that stand in for others there. */
  coins: Keypair
}

export function runnerKeys(secret: string): RunnerKeys {
  const seed = Keypair.fromSecret(secret).rawSecretKey()
  const one = (name: string) =>
    Keypair.fromRawEd25519Seed(
      hkdf(sha256, seed, undefined, new TextEncoder().encode(`stillmine/runner/${name}/v1`), 32),
    )
  return { market: one('market'), coins: one('coins') }
}
