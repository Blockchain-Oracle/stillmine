/** Whose place it is, by its own logo. */
import type { WayId } from '@stillmine/core/earn/ways'
import { WAYS } from '@stillmine/core/earn/ways'
import { useState } from 'react'
import blend from '../../logos/blend.png'
import noether from '../../logos/sites/noether.png'
import { useAroundWallet, useSaved } from '../bindings.tsx'
import { codeOf } from '../pieces.tsx'
import { ThingLogo } from '../thing.tsx'

export function WayLogo({ id }: { id: WayId }) {
  const { server } = useAroundWallet()
  const { network } = useSaved()
  const [failed, setFailed] = useState(false)
  const { holds, by } = WAYS[id]
  if (holds) return <ThingLogo of={{ id: holds, code: codeOf(holds) }} plain />
  const maker = by === 'zenex' && network === 'testnet' ? 'noether' : by
  const src = maker === 'blend' ? blend : maker === 'noether' ? noether : server.wayLogo(maker)
  if (failed) return <span className="wl-logo wl-letter">{maker.charAt(0).toUpperCase()}</span>
  return (
    <span className="wl-logo">
      <img src={src} alt="" onError={() => setFailed(true)} />
    </span>
  )
}
