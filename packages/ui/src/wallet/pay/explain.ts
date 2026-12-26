/** Why the passkey's answer came to nothing, for the page it was asked on. */
import { t } from '@lingui/core/macro'
import { NotSaved } from '@stillmine/core/flow'
import { PasskeyError } from '@stillmine/core/keys/passkey'
import { passkeyProblem } from '@stillmine/core/words'

export const unreached = () => t`Couldn’t reach Stellar. Nothing was sent.`
export const approving = (e: unknown) =>
  e instanceof PasskeyError
    ? passkeyProblem(e.problem, 'pay')
    : e instanceof NotSaved
      ? t`This browser can’t save anything right now. Nothing was sent.`
      : unreached()
