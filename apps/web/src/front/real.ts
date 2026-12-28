/**
 * The address on our front page. It's on Stellar's Testnet: `prove/front.ts` made it and wrote down what it did. Whether
 * its old key is off is read again while somebody looks.
 */
import { EXPLORER } from '@stillmine/core/config/links'
import { useEffect, useState } from 'react'
import { address, off as switched } from './happened.json'

export { address }
/** The very transaction that switched its old key off, on Stellar's public record. */
export const SWITCHED = `${EXPLORER.testnet}/tx/${switched.hash}`

/** Whether its old key is off, as Stellar says now. Until it has answered, it's as it was the day it was written down. */
export function useOff(): boolean {
  const [off, setOff] = useState(true)
  useEffect(() => {
    const stop = new AbortController()
    // The first picture doesn't wait for it, so what asks is fetched after.
    import('./holds.ts')
      .then(({ keyOff }) => keyOff(address, stop.signal))
      .then(setOff)
      .catch(() => undefined)
    return () => stop.abort()
  }, [])
  return off
}
