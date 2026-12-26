/**
 * The address on our front page, and what it did. All of it happened on Stellar's test network: `prove/front.ts` made
 * it and wrote it down. What it holds and whether its old key is off is read again while somebody looks.
 */
import { NETWORKS } from '@stillmine/core/config'
import { locale } from '@stillmine/core/say'
import { useEffect, useState } from 'react'
import happened from './happened.json'

const network = NETWORKS.testnet
export const real = happened
export const recordOf = (hash: string) => `${network.explorer}/tx/${hash}`
export const RECORD = `${network.explorer}/account/${real.address}`
export const short = `${real.address.slice(0, 4)}…${real.address.slice(-4)}`

export interface Now {
  xlm: string
  usdc: string
  /** Whether its old key is off. */
  off: boolean
  /** Read from Stellar just now, and not the day it was made. */
  live: boolean
}
const kept: Now = { ...real.holds, off: true, live: false }

export function useNow(): Now {
  const [now, setNow] = useState(kept)
  useEffect(() => {
    const stop = new AbortController()
    // The first picture doesn't wait for it, so what asks is fetched after.
    import('@stillmine/core/read')
      .then(({ readAccount }) => readAccount(network, real.address, stop.signal))
      .then((a) => {
        const holds = (code: string) =>
          a.coins.find((c) => c.code === code && Number(c.amount))?.amount ?? '0'
        if (a.opened) setNow({ xlm: holds('XLM'), usdc: holds('USDC'), off: !a.oldKey, live: true })
      })
      // Then it's what we wrote down, with its date.
      .catch(() => undefined)
    return () => stop.abort()
  }, [])
  return now
}

/** Two places are enough to read. Never more than there is. */
export const amount = (n: string) =>
  new Intl.NumberFormat(locale(), { maximumFractionDigits: 2, roundingMode: 'trunc' }).format(Number(n))
/** Every place, for the least somebody gets. */
export const exact = (n: string) =>
  new Intl.NumberFormat(locale(), { maximumFractionDigits: 7 }).format(Number(n))
export const when = (at: string) =>
  new Date(at).toLocaleString(locale(), { dateStyle: 'medium', timeStyle: 'short' })
export const clock = (at: string) =>
  new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
/** "quantum-safe" stays on one line, in letters this big. */
export const unbroken = (text: string) => text.replace(/(?<=\p{L})-(?=\p{L})/gu, '\u2060-\u2060')
