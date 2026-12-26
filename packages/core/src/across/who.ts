/** Who an address on another network is, as far as that network can say. Asked before anything is sent to it. */
import type { NetworkId, OtherId } from '../config/index.ts'
import { isNobody } from './address.ts'
import { whose } from './from-solana.ts'
import { isApp } from './other.ts'

/**
 * `new`: nobody has used it yet. Only Solana can say that. `app`: a program there decides over it, and not a person's
 * key. `not-one`: nobody could take the money out again. `shut`: it can't take dollars.
 */
export interface Who {
  is: 'person' | 'new' | 'app' | 'not-one' | 'shut'
  /** Their account for dollars isn't there yet. Circle opens it on the way, for a little more. */
  opens?: true
}
export async function whoIs(
  network: NetworkId,
  there: OtherId,
  to: string,
  signal?: AbortSignal,
): Promise<Who> {
  if (isNobody(network, to)) return { is: 'not-one' }
  if (there === 'solana') return whose(network, to, signal)
  return { is: (await isApp(network, there, to, signal)) ? 'app' : 'person' }
}
