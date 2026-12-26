/**
 * Wallets for other networks in this browser. Each of them says who it is when a page asks: the ones for Ethereum and
 * its family in one way (EIP-6963), the ones for Solana in another (the Wallet Standard). Some do both.
 */
import { t } from '@lingui/core/macro'
import { written } from '@stillmine/core/across/address'
import { addressIn, type OtherWallet } from '@stillmine/core/across/bring'
import { listen, type SolHere, solanaIn } from '@stillmine/core/across/standard'
import type { NetworkId, Shows } from '@stillmine/core/config'
import { PLACES } from '@stillmine/core/config/others'
import { useEffect, useState } from 'react'
import { useSaved, useWaited } from '../bindings.tsx'

export interface Their {
  id: string
  name: string
  /** Carried in what it said. One from a website would tell that site who looks. */
  picture?: string
  /** One in this browser, for Ethereum's family or for Solana. */
  kin?: OtherWallet
  sol?: SolHere
  /** One on a phone: the number our server knows it by, and what opens it. */
  phone?: { id: string; link?: string }
}

/** On Ethereum's family one address is theirs on every network. */
const everywhere = (network: NetworkId, by: string): Shows =>
  Object.fromEntries(PLACES[network].map((p) => [p.id, by]))
/** Asks a wallet in this browser whether we may see where its money is. */
export async function opens(network: NetworkId, { kin, sol }: Their): Promise<Shows> {
  if (sol) return { solana: await sol.open() }
  return kin ? everywhere(network, await addressIn(kin)) : {}
}
/** Tells when they pick another of its addresses. Nothing, once it shows none. */
export function onSwitch(network: NetworkId, their: Their, tell: (at?: Shows) => void): () => void {
  const { kin, sol } = their
  if (sol)
    return sol.onChange(() => {
      const [first] = sol.accounts()
      tell(first ? { solana: first } : undefined)
    })
  const { on, removeListener } = (kin ?? {}) as {
    on?: (e: string, f: (all: string[]) => void) => void
    removeListener?: (e: string, f: (all: string[]) => void) => void
  }
  // It says it all in small letters.
  const changed = ([by]: string[]) => tell(by ? everywhere(network, written(by)) : undefined)
  on?.call(kin, 'accountsChanged', changed)
  return () => removeListener?.call(kin, 'accountsChanged', changed)
}

/** They answer at once. One that takes longer still gets into the list. */
const ANSWERS = 300
/** Whoever wrote that wallet chose its name. */
const NAME = 24

type Said = CustomEvent<{
  info?: { uuid?: unknown; rdns?: unknown; name?: unknown; icon?: unknown }
  provider?: OtherWallet
}>
const called = (name: string) => name.trim().slice(0, NAME) || t`Your wallet`
const pictured = (icon: unknown) =>
  typeof icon === 'string' && icon.startsWith('data:image/') ? { picture: icon } : undefined
function kinIn({ detail }: Said): Their | undefined {
  const { info, provider } = detail ?? {}
  if (typeof provider?.request !== 'function' || typeof info?.name !== 'string') return undefined
  const name = called(info.name)
  return { id: String(info.rdns ?? info.uuid ?? name), name, kin: provider, ...pictured(info.icon) }
}
function solIn(network: NetworkId, one: unknown): Their | undefined {
  const found = solanaIn(network, one)
  const name = called(found?.name ?? '')
  return found && { id: `solana ${name}`, name, sol: found.wallet, ...pictured(found.icon) }
}

/** Nothing until they've had a moment to answer. */
export function useHere(): Their[] | undefined {
  const { network } = useSaved()
  const [all, setAll] = useState<Their[]>([])
  const waited = useWaited(ANSWERS)
  useEffect(() => {
    const add = (one?: Their) => one && setAll((had) => [...had.filter((x) => x.id !== one.id), one])
    const heard = (e: Event) => add(kinIn(e as Said))
    window.addEventListener('eip6963:announceProvider', heard)
    window.dispatchEvent(new Event('eip6963:requestProvider'))
    const stop = listen(window, (one) => add(solIn(network, one)))
    return () => {
      window.removeEventListener('eip6963:announceProvider', heard)
      stop()
    }
  }, [network])
  if (!all.length && !waited) return undefined
  // The browser inside some wallets' own apps only has the old way in, which says no name.
  const { ethereum } = window as { ethereum?: OtherWallet }
  const old = typeof ethereum?.request === 'function' && !all.some((w) => w.kin)
  return [...all, ...(old ? [{ id: 'this', name: t`Your wallet`, kin: ethereum }] : [])].toSorted(
    // One with two rows has the one for more networks first.
    (a, b) => a.name.localeCompare(b.name) || Number(!!a.sol) - Number(!!b.sol),
  )
}
