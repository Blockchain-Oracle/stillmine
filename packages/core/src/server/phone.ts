/**
 * A wallet on somebody's phone, reached through our server. It keeps the connection, because a phone stops our page
 * while its owner is in their wallet. Nothing here can make that wallet sign something the page wrote: our server only
 * switches the address it's connected to, or undoes that, and builds each step itself.
 */
import type { Asked } from '../chain/oldkey.ts'
import type { NetworkId } from '../config/index.ts'
import type { Reason } from '../flow/action.ts'
import type { Handed } from '../make/handed.ts'
import type { Agreed, Step } from '../make/index.ts'
import type { TheirTrouble } from '../wallet/outside.ts'

/** A wallet app that can be opened from here. */
export interface PhoneApp {
  id: string
  name: string
  /** What opens it. See `opening`. */
  link: string
  /** Made for Stellar, and what most of its people have. */
  known?: boolean
}

/** `code`: waits for them to open their wallet with it. `refused`: they said no. `gone`: that connection has ended. */
export type OnPhone =
  | { at: 'code'; uri: string }
  | { at: 'refused' }
  | { at: 'gone' }
  /** `app`: its number on the list, if it's there. `link`: what opens it. */
  | { at: 'here'; address: string; name: string; app?: string; link?: string; work?: Work }

/** What our server is doing with that wallet, or how it ended. */
export interface Work {
  does: 'switch' | 'undo'
  step?: Step
  /** Waits in their wallet, or, with `trouble`, for them to ask again. */
  asks?: { why: Asked; nth: number; trouble?: TheirTrouble }
  /** Something that was handed over can still land until then. */
  ends?: number
  end?: 'done' | 'undone' | 'off' | 'too-early'
  stopped?: Reason
}

/** An address they connected, and what its owner saw and agreed to. */
export interface ToSwitch extends Agreed {
  guard: string
  yesses: number
  ends?: number
}

export interface Phones {
  apps(network: NetworkId): Promise<PhoneApp[]>
  /** A new connection, and what opens their wallet with it. Only this device has its number. */
  start(network: NetworkId): Promise<{ phone: string; uri: string }>
  /** Asking keeps the code fresh: it's only good for five minutes. */
  at(network: NetworkId, phone: string, signal?: AbortSignal): Promise<OnPhone>
  /** `false`: that connection has ended. */
  switch(network: NetworkId, phone: string, p: ToSwitch & { handed: Handed }): Promise<boolean>
  /** Takes back what our guard was allowed. */
  undo(network: NetworkId, phone: string, p: ToSwitch): Promise<boolean>
  /** Asks their wallet once more for what it's waiting for. */
  again(network: NetworkId, phone: string): Promise<void>
  /** Stops where it is. It can go on later, or be undone. */
  stop(network: NetworkId, phone: string): Promise<void>
  /** Ends the connection. */
  end(network: NetworkId, phone: string): Promise<void>
}

/** Opens an app with a connect code, the way every wallet that speaks WalletConnect reads it. */
export const opening = (link: string, uri?: string) =>
  uri ? `${link}${link.endsWith('/') ? '' : '/'}wc?uri=${encodeURIComponent(uri)}` : link
