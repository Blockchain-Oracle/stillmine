/**
 * The address on our front page, and what it did. All of it happened on Stellar's Testnet: `prove/front.ts` made it and
 * wrote it down. Whether its old key is off is read again while somebody looks.
 */
import { NETWORKS } from '@stillmine/core/config'
import { useEffect, useState } from 'react'
import happened from './happened.json'

const network = NETWORKS.testnet
export const real = happened
export const recordOf = (hash: string) => `${network.explorer}/tx/${hash}`
export const RECORD = `${network.explorer}/account/${real.address}`
export const short = `${real.address.slice(0, 4)}…${real.address.slice(-4)}`

/** Whether its old key is off, as Stellar says now. Until it has answered, it's as it was the day it was written down. */
export function useOff(): boolean {
  const [off, setOff] = useState(true)
  useEffect(() => {
    const stop = new AbortController()
    // The first picture doesn't wait for it, so what asks is fetched after.
    import('@stillmine/core/read')
      .then(({ readAccount }) => readAccount(network, real.address, stop.signal))
      .then((a) => a.opened && setOff(!a.oldKey))
      .catch(() => undefined)
    return () => stop.abort()
  }, [])
  return off
}

/** "quantum-safe" stays on one line, in letters this big. */
export const unbroken = (text: string) => text.replace(/(?<=\p{L})-(?=\p{L})/gu, '\u2060-\u2060')
