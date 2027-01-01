/** Said over any page when something they did is over, or didn't go through. */
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ROUND } from '@stillmine/core/config'
import { type Action, needsLastLook, type What, whatLands } from '@stillmine/core/flow'
import { placeName } from '@stillmine/core/words'
import { AlertCircle, CheckCircle } from '../icons.tsx'
import { DID } from './earn/words.ts'
import { Toast } from './frame.tsx'
import { didOf, titleOf } from './perps/words.ts'
import { sum } from './pieces.tsx'

/** A trade is known by its name, and everything else by how much it is. */
const calledOf = (w: What) => (w.kind === 'trade' ? titleOf(w) : sum(w))

export const Ended = ({
  over,
  onOpen,
  onClose,
}: {
  over: Action
  onOpen: () => void
  onClose: () => void
}) => (
  <Toast {...{ onOpen, onClose }}>
    {over.state === 'done' ? <CheckCircle size={20} /> : <AlertCircle size={20} />}
    <span>
      {over.state === 'done'
        ? over.back
          ? t`${sum(over.what)} came back. They didn’t take it.`
          : over.job.link
            ? t`Your link for ${sum(over.what)} is ready`
            : over.what.kind === 'swap'
              ? t`Swapped ${sum(over.what)}`
              : over.what.kind === 'earn'
                ? `${DID[over.what.does]}: ${sum(over.what)}`
                : over.what.kind === 'out'
                  ? t`${sum({ ...over.what, amount: whatLands(over.what) })} arrived on ${placeName(over.what.there)}`
                  : over.what.kind === 'bet'
                    ? t`Your bet on ${ROUND.coins[over.what.round.coin].name} is in`
                    : over.what.kind === 'trade'
                      ? didOf(over.what)
                      : t`Sent ${sum(over.what)}`
        : needsLastLook(over)
          ? t`${calledOf(over.what)} hasn’t gone yet`
          : t`${calledOf(over.what)} didn’t go through`}
      {over.state !== 'done' && (
        <small>
          <Trans>See why</Trans>
        </small>
      )}
    </span>
  </Toast>
)
