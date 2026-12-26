/** Wallets for other networks in this browser. Each of them says who it is when a page asks (EIP-6963). */
import { t } from '@lingui/core/macro'
import type { OtherWallet } from '@stillmine/core/across/bring'
import type { OtherId } from '@stillmine/core/config'
import { useEffect, useState } from 'react'
import { useWaited } from '../bindings.tsx'

export interface Their {
  id: string
  name: string
  /** Carried in what it said. One from a website would tell that site who looks. */
  picture?: string
  /** One in this browser. */
  wallet?: OtherWallet
  /** One on a phone: the number our server knows it by, what opens it, and where it can send from. */
  phone?: { id: string; link?: string; places: OtherId[] }
}

/** They answer at once. One that takes longer still gets into the list. */
const ANSWERS = 300
/** Whoever wrote that wallet chose its name. */
const NAME = 24

type Said = CustomEvent<{
  info?: { uuid?: unknown; rdns?: unknown; name?: unknown; icon?: unknown }
  provider?: OtherWallet
}>
function whoIs({ detail }: Said): Their | undefined {
  const { info, provider } = detail ?? {}
  if (typeof provider?.request !== 'function' || typeof info?.name !== 'string') return undefined
  const { icon } = info
  const picture = typeof icon === 'string' && icon.startsWith('data:image/') ? icon : undefined
  const name = info.name.trim().slice(0, NAME) || t`Your wallet`
  return { id: String(info.rdns ?? info.uuid ?? name), name, wallet: provider, ...(picture && { picture }) }
}

/** Nothing until they've had a moment to answer. */
export function useHere(): Their[] | undefined {
  const [all, setAll] = useState<Their[]>([])
  const waited = useWaited(ANSWERS)
  useEffect(() => {
    const heard = (e: Event) => {
      const one = whoIs(e as Said)
      if (one) setAll((had) => [...had.filter((x) => x.id !== one.id), one])
    }
    window.addEventListener('eip6963:announceProvider', heard)
    window.dispatchEvent(new Event('eip6963:requestProvider'))
    return () => window.removeEventListener('eip6963:announceProvider', heard)
  }, [])
  if (all.length) return all.toSorted((a, b) => a.name.localeCompare(b.name))
  if (!waited) return undefined
  // The browser inside some wallets' own apps only has the old way in, which says no name.
  const { ethereum } = window as { ethereum?: OtherWallet }
  return typeof ethereum?.request === 'function'
    ? [{ id: 'this', name: t`Your wallet`, wallet: ethereum }]
    : []
}
