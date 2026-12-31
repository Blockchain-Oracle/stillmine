/** The runner's own accounts, all from one secret. None of them pays for anybody's wallet, so neither waits for the other. */
import { hkdf } from '@noble/hashes/hkdf.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { Keypair } from '@stellar/stellar-sdk'

export interface RunnerKeys {
  /** Keeps the prices of our market on Testnet, and owns what stands in it. */
  market: Keypair
  /** Makes the coins that stand in for others there. */
  coins: Keypair
  /** Puts our own money on both sides of a round, ends rounds and pays them out. What's kept of the wins comes to it. */
  rounds: Keypair
  /** Help it on Testnet when many rounds end at once. Anybody may pay a round out, and they can do nothing else. */
  hands: Keypair[]
  /** Each asks for the Testnet dollars that Noether gives an address once a day, and hands them to our market. */
  givers: Keypair[]
}
const HANDS = 4
const GIVERS = 6

export function runnerKeys(secret: string): RunnerKeys {
  const seed = Keypair.fromSecret(secret).rawSecretKey()
  const one = (name: string) =>
    Keypair.fromRawEd25519Seed(
      hkdf(sha256, seed, undefined, new TextEncoder().encode(`stillmine/runner/${name}/v1`), 32),
    )
  return {
    ...{ market: one('market'), coins: one('coins'), rounds: one('rounds') },
    hands: Array.from({ length: HANDS }, (_, i) => one(`rounds/${i + 1}`)),
    givers: Array.from({ length: GIVERS }, (_, i) => one(`gifts/${i + 1}`)),
  }
}
