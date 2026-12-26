/**
 * Wallets for Solana in this browser. They say who they are the way they've all agreed on (the Wallet Standard): one
 * that's there already hears that a page is ready, and one that comes later says so itself. What they hand over is
 * theirs, so each part of it is looked at before it's used.
 */
import type { NetworkId } from '../config/index.ts'
import { SOLANA } from '../config/others.ts'
import { OtherError, said, saysIn } from './bring.ts'
import { isSolana } from './letters.ts'

/** A wallet for Solana, in this browser or on a phone. */
export interface SolWallet {
  /** Waits until it's in front of them, as far as anyone can tell. Only one on a phone can be closed. */
  awake?(): Promise<void>
  /** The addresses it shows now. */
  accounts(): string[]
  /** Asks its owner to put their name on a paper. It may have added to it, so what comes back is the whole paper. */
  sign(by: string, whole: Uint8Array): Promise<Uint8Array>
}
/** One in this browser. */
export interface SolHere extends SolWallet {
  /** Asks its owner whether we may see their address. */
  open(): Promise<string>
  /** Tells whenever it shows other addresses. */
  onChange(tell: () => void): () => void
}
export interface Found {
  name: string
  icon?: string
  wallet: SolHere
}

interface Account {
  address: string
  chains?: readonly string[]
}
interface Features {
  'standard:connect'?: { connect?: () => Promise<{ accounts?: readonly Account[] }> }
  'standard:events'?: { on?: (event: 'change', tell: () => void) => () => void }
  'solana:signTransaction'?: {
    supportedTransactionVersions?: readonly unknown[]
    signTransaction?: (p: {
      account: Account
      transaction: Uint8Array
      chain: string
    }) => Promise<readonly { signedTransaction?: Uint8Array }[]>
  }
}
interface Theirs {
  name?: unknown
  icon?: unknown
  chains?: readonly string[]
  accounts?: readonly Account[]
  features?: Features
}

/** These wallets have no number for a no that they all use. */
const NO = /\b(reject|declin|denied|cancel)/i
export function saidThere(e: unknown): OtherError {
  const is = said(e)
  return is.why === 'other' && NO.test(saysIn(e)) ? new OtherError('no', e) : is
}
const trouble = (e: unknown) => {
  throw saidThere(e)
}

/** What it is to us. Nothing, for one that isn't for Solana or can't do what we ask of it. */
export function solanaIn(network: NetworkId, one: unknown): Found | undefined {
  const w = one as Theirs | undefined
  const { called } = SOLANA[network]
  const connect = w?.features?.['standard:connect']
  const signs = w?.features?.['solana:signTransaction']
  if (typeof w?.name !== 'string' || !w.chains?.includes(called)) return undefined
  if (!connect?.connect || !signs?.signTransaction || !signs.supportedTransactionVersions?.includes(0))
    return undefined
  const usable = (all: readonly Account[] = w.accounts ?? []) =>
    all.filter((a) => isSolana(a.address) && (!a.chains || a.chains.includes(called)))
  return {
    name: w.name,
    ...(typeof w.icon === 'string' && { icon: w.icon }),
    wallet: {
      accounts: () => usable().map((a) => a.address),
      async open() {
        const back = await connect.connect?.().catch(trouble)
        const [first] = [...usable(back?.accounts), ...usable()]
        if (!first) throw new OtherError('other')
        return first.address
      },
      onChange: (tell) => w.features?.['standard:events']?.on?.('change', tell) ?? (() => {}),
      async sign(by, transaction) {
        const account = usable().find((a) => a.address === by)
        if (!account) throw new OtherError('changed')
        const back = await signs.signTransaction?.({ account, transaction, chain: called }).catch(trouble)
        const whole = back?.[0]?.signedTransaction
        if (!(whole instanceof Uint8Array)) throw new OtherError('other')
        return whole
      },
    },
  }
}

/** Every wallet that says it's there, now or later. */
export function listen(at: EventTarget, tell: (one: unknown) => void): () => void {
  const api = Object.freeze({
    register: (...all: unknown[]) => {
      for (const one of all) tell(one)
      return () => {}
    },
  })
  const heard = (e: Event) => {
    const { detail } = e as CustomEvent<unknown>
    if (typeof detail === 'function') detail(api)
  }
  at.addEventListener('wallet-standard:register-wallet', heard)
  at.dispatchEvent(new CustomEvent('wallet-standard:app-ready', { detail: api }))
  return () => at.removeEventListener('wallet-standard:register-wallet', heard)
}
