/** Who does the work behind it, in one sentence each, with their own marks between the words. */
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import aqua from '@stillmine/ui/logos/aqua.svg?no-inline'
import blend from '@stillmine/ui/logos/blend.png?no-inline'
import arbitrum from '@stillmine/ui/logos/networks/arbitrum.svg?no-inline'
import arc from '@stillmine/ui/logos/networks/arc.svg?no-inline'
import avalanche from '@stillmine/ui/logos/networks/avalanche.svg?no-inline'
import base from '@stillmine/ui/logos/networks/base.svg?no-inline'
import ethereum from '@stillmine/ui/logos/networks/ethereum.svg?no-inline'
import optimism from '@stillmine/ui/logos/networks/optimism.svg?no-inline'
import polygon from '@stillmine/ui/logos/networks/polygon.svg?no-inline'
import solana from '@stillmine/ui/logos/networks/solana.svg?no-inline'
import usdc from '@stillmine/ui/logos/usdc.svg?no-inline'
import xlm from '@stillmine/ui/logos/xlm.svg?no-inline'
import type { ReactNode } from 'react'
import { Round } from './round.tsx'

const NETWORKS = {
  ...{ Ethereum: ethereum, Base: base, Solana: solana, Arbitrum: arbitrum },
  ...{ Optimism: optimism, Polygon: polygon, Avalanche: avalanche, Arc: arc },
}
/** A mark and the word after it are never parted. */
const Who = ({ marks, children }: { marks: ReactNode; children: ReactNode }) => (
  <b>
    <span className="rn-marks">{marks}</span>
    {children}
  </b>
)
const stellar = <Round logo={xlm} on="black" />
const circle = <Round logo={usdc} />
const aquarius = <Round logo={aqua} />
const pool = <Round logo={blend} on="white" />
const eight = Object.entries(NETWORKS).map(([name, logo]) => (
  <Round key={name} {...{ logo, name }} on="white" />
))

export const Runs = () => (
  <section className="rn">
    <h2 className="sr-only">{t`Who does the work`}</h2>
    <p>
      <Trans>
        Your address stays on <Who marks={stellar}>Stellar</Who>. <Who marks={circle}>Circle</Who> makes USDC,
        and moves it to <Who marks={eight}>eight networks</Who> and back. <Who marks={aquarius}>Aquarius</Who>{' '}
        swaps your coins. <Who marks={pool}>Blend</Who> lends and borrows.
      </Trans>
    </p>
  </section>
)
