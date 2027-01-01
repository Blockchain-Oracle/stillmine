/** What Stellar says now, asked again every few seconds while somebody looks: the wallet's dollars, the block, XLM's price. */
import { useEffect, useState } from 'react'
import { asks, type Bounty } from '../bounty.ts'

/** Stellar makes a block about every five seconds. */
const EVERY = 5_000
export interface Live {
  holds?: number
  block?: number
  /** Dollars for one XLM. */
  lumen?: number
  /** Stellar didn't answer the last time. What's here is from before. */
  lost?: boolean
}

export function useLive({ network, address, holds, is }: Bounty): Live {
  const [live, setLive] = useState<Live>({})
  useEffect(() => {
    let here = true
    let next: ReturnType<typeof setTimeout>
    const looks = async () => {
      if (!document.hidden) {
        const stellar = await import('../holds.ts')
        const [there, lumen] = await Promise.allSettled([
          address
            ? stellar.holds(network, address)
            : stellar.block(network).then((block) => ({ block, holds })),
          network === 'mainnet' ? stellar.lumen() : undefined,
        ])
        if (!here) return
        const said = there.status === 'fulfilled' ? there.value : undefined
        const paid = lumen.status === 'fulfilled' ? lumen.value : undefined
        setLive((was) => ({
          ...was,
          ...(said?.holds !== undefined && { holds: said.holds }),
          // An older answer never takes the place of a newer one.
          ...(said?.block && { block: Math.max(said.block, was.block ?? 0) }),
          ...(paid && { lumen: paid }),
          lost: !said,
        }))
        // The money came or went: whoever says where the bounty stands looks again.
        if (address && said?.holds !== undefined && said.holds !== holds) void asks()
      }
      next = setTimeout(looks, EVERY)
    }
    const back = () => {
      if (document.hidden) return
      clearTimeout(next)
      void looks()
    }
    void looks()
    document.addEventListener('visibilitychange', back)
    return () => {
      here = false
      clearTimeout(next)
      document.removeEventListener('visibilitychange', back)
    }
  }, [network, address, holds])
  return is === 'soon' ? { ...live, holds: undefined } : live
}
