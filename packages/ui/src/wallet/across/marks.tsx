/** A network's own mark, alone or on the dollar's own, so "USDC on Base" is one picture. */
import type { OtherId } from '@stillmine/core/config'
import arbitrum from '../../logos/networks/arbitrum.svg'
import arc from '../../logos/networks/arc.svg'
import avalanche from '../../logos/networks/avalanche.svg'
import base from '../../logos/networks/base.svg'
import ethereum from '../../logos/networks/ethereum.svg'
import optimism from '../../logos/networks/optimism.svg'
import polygon from '../../logos/networks/polygon.svg'
import solana from '../../logos/networks/solana.svg'
import usdc from '../../logos/usdc.svg'

export const MARKS: Record<OtherId, string> = {
  ...{ ethereum, base, arbitrum, polygon, optimism, avalanche, arc, solana },
}

export const PlaceMark = ({ id }: { id: OtherId }) => (
  <span className="wl-logo sc-place">
    <img src={MARKS[id]} alt="" />
  </span>
)
export const DollarAt = ({ id }: { id: OtherId }) => (
  <span className="sc-at">
    <span className="wl-logo">
      <img src={usdc} alt="" />
    </span>
    <PlaceMark id={id} />
  </span>
)
