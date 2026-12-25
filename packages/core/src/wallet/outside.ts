/**
 * Somebody else's wallet, in the same browser. It keeps its key: we ask it for an address, and to sign what we show it.
 * What it gives back is checked by `signedByThem` before anything is sent.
 */
import type { Asked } from '../chain/oldkey.ts'
import type { NetworkId } from '../config/index.ts'
import type { Theirs } from '../make/index.ts'

export interface TheirWallet {
  id: string
  name: string
}

/**
 * `refused`: they said no there. `gone`: that wallet isn't in this browser anymore. `network`: it's on another network.
 * `address`: it's showing another address. `changed`: what came back isn't what we asked. `silent`: no answer.
 */
export type TheirTrouble = 'refused' | 'gone' | 'network' | 'address' | 'changed' | 'silent'

export class TheirsError extends Error {
  override name = 'TheirsError'
  trouble: TheirTrouble
  constructor(trouble: TheirTrouble, detail?: string) {
    super(detail ?? trouble)
    this.trouble = trouble
  }
}

/** The numbers are SEP-43's for a wallet in a browser, then WalletConnect's. Not every wallet uses them, so its words count too. */
const REFUSED = [-4, 4001, 5000]
export function troubleOf(e: unknown): TheirTrouble {
  if (e instanceof TheirsError) return e.trouble
  const { code, message = '' } = (e ?? {}) as { code?: number; message?: string }
  if (REFUSED.includes(Number(code)) || /reject|declin|denied|cancel|refus/i.test(String(message)))
    return 'refused'
  if (/not (connected|installed|available|found)/i.test(String(message))) return 'gone'
  return 'silent'
}

/** How to reach them. Only a website has it: nobody's wallet looks into an extension's own pages. */
export interface Outside {
  /** The ones that are here now. */
  list(): Promise<TheirWallet[]>
  /** The address it's showing. Its own window may open first. */
  connect(id: string, network: NetworkId): Promise<string>
  /** Opens its own window. Comes back with the signed transaction. */
  sign(id: string, envelope: string, p: { network: NetworkId; address: string }): Promise<string>
}

/** One yes we need from their wallet, while it's being waited for. */
export interface Asks {
  by: Theirs
  why: Asked
  /** Which one this is, and how many there will be. */
  nth: number
  of: number
  /** Their wallet's window is open right now. */
  open?: boolean
  /** What went wrong the last time. It can always be asked again. */
  trouble?: TheirTrouble
}
