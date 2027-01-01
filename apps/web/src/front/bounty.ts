/**
 * Where the $500 bounty stands. The key and the date come from our server and the dollars from Stellar itself, so it
 * opens without a new version of this page. Until then our server has no key to give, and neither has this code.
 */
import type { NetworkId } from '@stillmine/core/config'
import { useEffect, useState, useSyncExternalStore } from 'react'

export const LASTS = 14 * 24 * 3_600_000
export const PRIZE = 500
export interface Bounty {
  is: 'soon' | 'open' | 'held' | 'moved'
  network: NetworkId
  /** Known before it opens, once the day is set. */
  opens?: number
  key?: string
  address?: string
  /** The dollars in it, as Stellar says now. Not there while Stellar can't be read. */
  holds?: number
  /** When the money left, if it did. */
  went?: number
}

/** The prize as people say it. On Testnet it isn't dollars. */
export const prize = ({ network }: Bounty) => (network === 'mainnet' ? `$${PRIZE}` : `${PRIZE} Testnet USDC`)
export const ends = ({ opens }: Bounty) => opens && opens + LASTS
/** Days, hours, minutes and seconds: to the opening, then to the end. Once the money has left, it stands where it stopped. */
export function left(it: Bounty, now: number): [number, number, number, number] {
  const end = ends(it)
  const ms = !end
    ? LASTS
    : it.is === 'soon'
      ? end - LASTS - now
      : it.is === 'open'
        ? end - now
        : it.is === 'moved' && it.went
          ? end - it.went
          : 0
  const s = Math.max(0, Math.floor(ms / 1000))
  return [Math.floor(s / 86_400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60]
}
export const two = (n: number) => String(n).padStart(2, '0')

async function read(): Promise<Bounty> {
  const r = await fetch(`${import.meta.env.VITE_API}/bounty`)
  if (!r.ok) throw new Error(`${r.status}`)
  const { network = 'mainnet', opens, key, address } = (await r.json()) as Partial<Bounty>
  if (!key || !address || !opens || opens > Date.now())
    return opens ? { is: 'soon', network, opens } : { is: 'soon', network }
  return (await import('./holds.ts')).stands({ network, opens, key, address })
}

/** Everything that shows it shows the same one. It's asked for after the first picture, and each minute after that. */
let it: Bounty = { is: 'soon', network: 'mainnet' }
const told = new Set<() => void>()
let again: ReturnType<typeof setInterval> | undefined
/** Asks again now. */
export const asks = () =>
  read().then(
    (is) => {
      it = is
      for (const tell of told) tell()
    },
    // What we can't read stays as it was. It's never called open or moved on a guess.
    () => undefined,
  )
function listens(tell: () => void) {
  if (!told.size) {
    void asks()
    again = setInterval(asks, 60_000)
  }
  told.add(tell)
  return () => {
    told.delete(tell)
    if (!told.size) clearInterval(again)
  }
}
export const useBounty = (): Bounty => useSyncExternalStore(listens, () => it)

/** The time, each second while its clock runs. Only what asks for this is drawn again. */
export function useNow(of: Bounty): number {
  const [now, setNow] = useState(Date.now)
  // The moment it opens, or ends.
  const next = of.is === 'soon' ? of.opens : of.is === 'open' ? ends(of) : undefined
  useEffect(() => {
    if (!next) return
    const tick = setInterval(() => {
      const at = Date.now()
      setNow(at)
      if (at >= next && Math.floor(at / 1000) % 5 === 0) void asks()
    }, 1000)
    return () => clearInterval(tick)
  }, [next])
  return now
}
