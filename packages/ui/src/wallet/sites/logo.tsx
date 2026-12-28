/**
 * A site's own logo. Our server fetches the icon it has at its own web address, and in a browser the extension reads it
 * in the page. On a white tile with round corners, so it's never taken for a coin or for somebody.
 */
import type { SiteWho } from '@stillmine/core/server'
import { type CSSProperties, type ReactNode, useState } from 'react'
import { Globe } from '../../icons.tsx'
import { useAroundWallet } from '../bindings.tsx'
import './reach.css'

/** The globe is what a browser shows too, for a site that has no icon at all. */
export function SiteLogo({ of, size = 44 }: { of?: SiteWho | undefined; size?: number }) {
  const { server } = useAroundWallet()
  const [failed, setFailed] = useState<string>()
  const host = of?.real || of?.says
  const from = of?.logo ?? (host ? server.siteLogo(host) : undefined)
  const has = !!from && failed !== from
  return (
    <span
      className="si-logo"
      data-has={has || undefined}
      style={{ '--size': `${size}px` } as CSSProperties}
      aria-hidden="true"
    >
      {has ? (
        <img key={from} src={from} alt="" onError={() => setFailed(from)} />
      ) : (
        <Globe size={Math.round(size * 0.5)} />
      )}
    </span>
  )
}

/**
 * How far a site gets. `asks`: it isn't connected yet. `sees`: up to the ring, and no further. `in`: they said yes, so the
 * ring is open and the line goes through. `off`: it gets nowhere.
 */
export type Reaches = 'asks' | 'sees' | 'in' | 'off'
export const Reaching = ({ is, who, to }: { is: Reaches; who?: SiteWho | undefined; to: ReactNode }) => (
  <div className="si-reach" data-is={is} aria-hidden="true">
    <SiteLogo of={who} size={72} />
    <svg width="92" height="104" viewBox="0 0 92 104" aria-hidden="true">
      <path d="M7 42C30 42 38 52 80 52" />
      <path d="M80 52H107" pathLength={1} />
    </svg>
    {to}
  </div>
)
