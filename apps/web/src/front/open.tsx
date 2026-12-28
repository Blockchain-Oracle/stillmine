/** The first thing they see: what it is in one sentence, and one real address before and after. */
import { t } from '@lingui/core/macro'
import { FIRST_NETWORK, NETWORKS } from '@stillmine/core/config'
import { unbroken } from '@stillmine/ui/unbroken'
import { Away } from './away.tsx'
import { Half } from './half.tsx'
import { RECORD, real, short } from './real.ts'
import { Start } from './start.tsx'

export function Open({ onLook }: { onLook: () => void }) {
  return (
    <section className="ob">
      <div className="ob-says">
        <h1>{unbroken(t`Keep your Stellar address.\nMake it quantum-safe.`)}</h1>
        <p>
          {t`The old key is switched off and a quantum-safe one takes over, with a whole wallet around it. No address yet? Your face or finger makes one.`}
        </p>
        <div className="ob-go">
          <Start />
          <button type="button" className="fr-button" data-quiet onClick={onLook}>
            {t`Look around first`}
          </button>
        </div>
        {NETWORKS[FIRST_NETWORK].friendbot && (
          <small>{t`Gas is on us. On Testnet, coins are free too.`}</small>
        )}
      </div>
      <div className="ob-art">
        <Half of={real.address} />
        <p className="ob-proof">
          <b dir="ltr">{short}</b> {t`is a real address on Testnet.`}{' '}
          <Away to={RECORD}>{t`Check it on Stellar’s record`}</Away>
        </p>
      </div>
    </section>
  )
}
