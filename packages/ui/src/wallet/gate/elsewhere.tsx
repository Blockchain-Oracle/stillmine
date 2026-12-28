/** In a small window of the extension while there's no wallet: it's made in a full tab, and this goes on by itself after that. */
import { t } from '@lingui/core/macro'
import { Button } from '../../parts.tsx'
import { useAroundWallet } from '../bindings.tsx'
import { Reaching } from '../sites/logo.tsx'
import { siteName } from '../sites/visit.tsx'
import { Figure } from './figure.tsx'
import { Gate } from './gate.tsx'

export default function Elsewhere() {
  const { extension } = useAroundWallet()
  const site = extension?.who
  const who = site && siteName(site)
  return (
    <Gate
      // Where their face will be, there are only its marks.
      art={site ? <Reaching who={site} is="asks" to={<Figure />} /> : <Figure />}
      title={who ? t`${who} is waiting for you` : t`You don’t have a wallet here yet`}
      says={
        who
          ? t`Make your wallet or open it, in a full tab. Then you answer here.`
          : t`Make your wallet or open it, in a full tab. Then it shows up here.`
      }
      acts={<Button onClick={() => extension?.tab()}>{t`Open the tab`}</Button>}
    />
  )
}
