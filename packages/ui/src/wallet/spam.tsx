/** Payments too small to be worth anything, from people they don't know. They're counted, and shown when asked for. */
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'

export const Spam = ({ count, shown, onTurn }: { count: number; shown: boolean; onTurn: () => void }) => (
  <button type="button" className="wl-extra" aria-expanded={shown} onClick={onTurn}>
    <Trans>
      {count} likely spam · <u>{shown ? t`Hide` : t`Show`}</u>
    </Trans>
  </button>
)
