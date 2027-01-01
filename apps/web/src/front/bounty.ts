/** Only the bounty server knows when it opens. Only Stellar knows the balance. */
import { useSyncExternalStore } from 'react'

const LASTS = 14 * 24 * 3_600_000
const PRIZE = 500
export interface Bounty {
  is: 'checking' | 'soon' | 'open' | 'held' | 'moved' | 'unavailable'
  key?: string
  address?: string
  opens?: number
  usdc?: string
  xlm?: string
}

/** Keep all the hours together, including the first 14 days (336 hours). */
export function left({ is, opens }: Bounty, now: number) {
  const ms = is === 'soon' ? LASTS : is === 'open' && opens ? opens + LASTS - now : 0
  const s = Math.ceil(Math.max(0, Math.min(ms, LASTS)) / 1000)
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, '0'))
}

async function read(): Promise<Bounty> {
  const r = await fetch(`${import.meta.env.VITE_API}/bounty`, {
    cache: 'no-store',
    signal: AbortSignal.timeout(12000),
  })
  if (!r.ok) throw new Error(`${r.status}`)
  const b = (await r.json()) as Bounty
  if (b.is === 'soon') return { is: 'soon' }
  const { opens, address, key } = b
  if (!key || !address || !opens || !Number.isFinite(opens)) throw new Error('Incomplete bounty')
  if (opens > Date.now()) return { is: 'soon' }
  const { usdc, xlm, off } = await (await import('./holds.ts')).holds(address)
  const is = Number(usdc) < PRIZE ? 'moved' : Date.now() >= opens + LASTS ? 'held' : 'open'
  return { is, address, opens, usdc, xlm, key: off && is === 'open' ? key : undefined }
}

/** Both clocks use the same instant. At zero, hide the key and check the result before naming it. */
let state: [Bounty, number] = [{ is: 'checking' }, Date.now()]
const told = new Set<() => void>()
let again: ReturnType<typeof setTimeout> | undefined
let clock: ReturnType<typeof setInterval> | undefined
let request = 0
function show(it: Bounty) {
  state = [it, Date.now()]
  for (const tell of told) tell()
}
async function ask() {
  const id = ++request
  clearTimeout(again)
  const it = await read().catch((): Bounty => ({ is: 'unavailable' }))
  if (id !== request) return
  clearInterval(clock)
  show(it)
  if (it.is === 'open') {
    clock = setInterval(() => {
      if (it.opens && Date.now() >= it.opens + LASTS) {
        clearInterval(clock)
        show({ is: 'checking', address: it.address })
        void ask()
      } else show(it)
    }, 1000)
  }
  again = setTimeout(ask, it.is === 'unavailable' ? 10000 : 60000)
}
function listens(tell: () => void) {
  if (!told.size) void ask()
  told.add(tell)
  return () => {
    told.delete(tell)
    if (!told.size) {
      request++
      clearTimeout(again)
      clearInterval(clock)
      state = [{ is: 'checking' }, Date.now()]
    }
  }
}
export const useBounty = () => useSyncExternalStore(listens, () => state)
