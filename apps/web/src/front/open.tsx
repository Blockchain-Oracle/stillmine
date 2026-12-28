/** The first thing they see: what it is in one sentence, and one real address before and after. */
import { t } from '@lingui/core/macro'
import { FIRST_NETWORK, NETWORKS } from '@stillmine/core/config'
import { Away } from './away.tsx'
import { Half } from './half.tsx'
import { RECORD, real, short, unbroken } from './real.ts'
import { Start } from './start.tsx'

export function Open({ onLook }: { onLook: () => void }) {
  return (
    <section className="ob">
      <div className="ob-says">
        <h1>{unbroken(t`An everyday Stellar wallet that’s already quantum-safe.`)}</h1>
        <p>
          {t`Pay anyone, swap and earn. Keep the Stellar address you already have, or start fresh with your face or finger.`}
        </p>
        <div className="ob-go">
          <Start />
          <button type="button" className="fr-button" data-quiet onClick={onLook}>
            {t`Look around first`}
          </button>
        </div>
        {NETWORKS[FIRST_NETWORK].friendbot && (
          <small>{t`On Testnet for now, where coins are free and worth nothing.`}</small>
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
