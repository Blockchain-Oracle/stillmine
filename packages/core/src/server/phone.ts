/**
 * A wallet on somebody's phone, reached through our server. It keeps the connection, because a phone stops our page
 * while its owner is in their wallet. Nothing here can make that wallet sign something the page wrote: our server only
 * switches the address it's connected to, undoes that, or brings dollars over from another network. It builds each step
 * itself.
 */
import type { Bringing, OtherNo } from '../across/bring.ts'
import type { Announced } from '../across/coming.ts'
import type { Asked } from '../chain/oldkey.ts'
import type { NetworkId, Shows } from '../config/index.ts'
import type { Reason } from '../flow/action.ts'
import type { Handed } from '../make/handed.ts'
import type { Agreed, Step } from '../make/index.ts'
import type { TheirTrouble } from '../wallet/outside.ts'

/** What a message goes through: Apple or Google for our app, and the browser's own for the website and the extension. */
export type PhoneKind = 'ios' | 'android' | 'web'
/**
 * What an app wants to be told about while it's closed. Only a wallet knows the numbers of its sites. `mark`: what this
 * phone calls it. That's all a message carries, so whoever brings it can't tell which address or site it's about.
 */
export interface Hears {
  /** `only`: just what comes in, a loan that's close to being sold, how a round went, or a trade. Missing: all of it. */
  addresses: {
    network: NetworkId
    id: string
    mark: string
    only?: ('money' | 'loan' | 'round' | 'trade')[]
  }[]
  sites: { network: NetworkId; id: string; mark: string }[]
}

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
  | ({ at: 'here'; address: string; name: string; app?: string; link?: string } & {
      work?: Work
      /** Only a wallet for other networks: the ones it can send from, and what it's asked for now. */
      places?: Shows
      brings?: Brought
    })

/** What a connection is for: an address here that's switched, or dollars from another network. */
export type PhoneFor = 'switch' | 'other'

/** How far our server is with asking for them. `hash`: its owner has said the last yes. `no`: why it stopped. */
export interface Brought {
  id: string
  step: Bringing
  hash?: string
  no?: OtherNo
}
/** What its owner saw on our page. `most`: what Circle may keep of it at the very most. */
export interface ToBring extends Omit<Announced, 'by' | 'hash'> {
  most: string
}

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
  apps(network: NetworkId, what?: PhoneFor): Promise<PhoneApp[]>
  /** A new connection, and what opens their wallet with it. Only this device has its number. */
  start(network: NetworkId, what?: PhoneFor): Promise<{ phone: string; uri: string }>
  /** Asking keeps the code fresh: it's only good for five minutes. */
  at(network: NetworkId, phone: string, signal?: AbortSignal): Promise<OnPhone>
  /** `false`: that connection has ended. */
  switch(network: NetworkId, phone: string, p: ToSwitch & { handed: Handed }): Promise<boolean>
  /** Takes back what our guard was allowed. */
  undo(network: NetworkId, phone: string, p: ToSwitch): Promise<boolean>
  /** Asks a wallet for other networks to send dollars here. The same one twice is asked for once. */
  bring(network: NetworkId, phone: string, p: ToBring): Promise<boolean>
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
