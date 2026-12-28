/**
 * Where the $500 bounty stands. The key and the date come from our server and the dollars from Stellar itself, so it
 * opens without a new version of this page. Until then our server has no key to give, and neither has this code.
 */
import { useEffect, useState, useSyncExternalStore } from 'react'

const HOUR = 3_600_000
/** Two weeks: 56 times six hours, and a Stellar secret key has 56 letters. */
const [STEP, LASTS] = [6 * HOUR, 14 * 24 * HOUR]
const PRIZE = 500
export interface Bounty {
  is: 'soon' | 'open' | 'held' | 'moved'
  key?: string
  address?: string
  opens?: number
  /** What's in it, as Stellar says now. */
  holds?: number
}

/** How many of its letters are out. */
export const gone = ({ is, opens }: Bounty, now: number) =>
  is === 'open' && opens ? (now - opens) / STEP : is === 'moved' ? 56 : 0
/** Days, hours, minutes and seconds. */
export function left({ opens }: Bounty, now: number): [number, number, number, number] {
  const s = Math.max(0, Math.floor(((opens ?? now) + LASTS - now) / 1000))
  return [Math.floor(s / 86_400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60]
}
export const two = (n: number) => String(n).padStart(2, '0')

async function read(): Promise<Bounty> {
  const r = await fetch(`${import.meta.env.VITE_API}/bounty`)
  if (!r.ok) throw new Error(`${r.status}`)
  const said = (await r.json()) as Pick<Bounty, 'key' | 'address' | 'opens'>
  if (!said.key || !said.address || !said.opens) return { is: 'soon' }
  const holds = await (await import('./holds.ts')).holds(said.address)
  const over = Date.now() >= said.opens + LASTS
  return { ...said, holds, is: holds < PRIZE ? 'moved' : over ? 'held' : 'open' }
}

/** The strip and the poster show the same one. It's asked for after the first picture, and each minute after that. */
let it: Bounty = { is: 'soon' }
const told = new Set<() => void>()
let again: ReturnType<typeof setInterval> | undefined
const asks = () =>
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

export function useBounty(): [Bounty, number] {
  const is = useSyncExternalStore(listens, () => it)
  const [now, setNow] = useState(Date.now)
  const runs = is.is === 'open'
  useEffect(() => {
    if (!runs) return
    const tick = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(tick)
  }, [runs])
  return [is, now]
}
