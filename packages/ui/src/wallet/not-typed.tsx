import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { DOCS } from '@stillmine/core/config'
import { Button } from '../parts.tsx'
import { Scene } from './scene.tsx'

/** Their backup words open their wallet. The place to type them isn't a website, and this one says so. */
export const NotTyped = ({ onBack }: { onBack: () => void }) => (
  <Scene title={t`We never ask for words here`} onBack={onBack}>
    <p className="sc-say">
      <Trans>
        Scams copy websites to steal words. So backup words are only typed in Stillmine’s extension and phone
        app, and those aren’t out yet.
      </Trans>
    </p>
    <p className="sc-say">
      <Trans>Until then, open your wallet with its passkey, on any device that has it.</Trans>
    </p>
    <div className="sc-foot">
      <Button onClick={onBack}>{t`Go back`}</Button>
      <a href={`${DOCS}/check/leave`} target="_blank" rel="noreferrer" className="wl-text">
        {t`I only have my words`}
      </a>
    </div>
  </Scene>
)
