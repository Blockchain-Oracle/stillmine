/** Bringing in an address someone already has. Loads Stellar's library; reading what they typed is in `words.ts`. */
import { Keypair } from '@stellar/stellar-sdk'
import { fromHex, hex } from '../chain/value.ts'
import { BRING, type Network } from '../config/index.ts'
import { type Account, readAccount } from '../read/index.ts'
import { secretsOf } from './keys.ts'

export * from './clean.ts'
export * from './count.ts'
export * from './given.ts'
export * from './look.ts'

export type Secret = { words: string } | { secret: string }

/** One address behind what they typed. The secret stays in memory, and is wiped when it's no longer needed. */
export interface Opened extends Account {
  secret: Uint8Array
}

/** The first address behind words, whether or not anyone ever opened it. */
export async function addressBehind(words: string): Promise<string> {
  const [secret] = await secretsOf(words, 1)
  const address = Keypair.fromRawEd25519Seed(secret as Uint8Array<ArrayBuffer>).publicKey()
  secret?.fill(0)
  return address
}

/** Every address behind these words that's been opened. */
export async function openedBy(network: Network, typed: Secret, signal?: AbortSignal): Promise<Opened[]> {
  const secrets =
    'words' in typed
      ? await secretsOf(typed.words, BRING.addresses)
      : [fromHex(hex(Keypair.fromSecret(typed.secret).rawSecretKey()))]
  const all = await Promise.all(
    secrets.map(async (secret): Promise<Opened> => {
      const owner = Keypair.fromRawEd25519Seed(secret as Uint8Array<ArrayBuffer>).publicKey()
      return { ...(await readAccount(network, owner, signal)), secret }
    }),
  )
  for (const a of all) if (!a.opened) a.secret.fill(0)
  return all.filter((a) => a.opened)
}
