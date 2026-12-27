import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { DOCS } from '@stillmine/core/config'
import { ButtonLink } from '../../../parts.tsx'
import { TextButton } from '../../pieces.tsx'
import { Scene } from '../../scene.tsx'

/** Their backup words open their wallet. The place to type them isn't a website, and this one says so. */
export const NotTyped = ({ onBack }: { onBack: () => void }) => (
  <Scene title={t`We never ask for words here`} onBack={onBack}>
    <p className="sc-say">
      <Trans>
        Scams copy websites to steal words. So yours are only typed in Stillmine’s browser extension, on a
        computer.
      </Trans>
    </p>
    <p className="sc-say">
      <Trans>Does any device still have your passkey? That opens your wallet without them.</Trans>
    </p>
    <div className="sc-foot">
      <ButtonLink href={`${DOCS}/use/extension`} away>
        {t`Get the extension`}
      </ButtonLink>
      <TextButton onClick={onBack}>{t`Go back`}</TextButton>
    </div>
  </Scene>
)
