import { t } from '@lingui/core/macro'
import { useLocation } from 'wouter'
import { useAround } from '../data.tsx'
import { Button } from '../parts.tsx'
import { offline } from './pieces.tsx'
import { Scene } from './scene.tsx'

/**
 * Loading the whole page again is the only thing that helps: the browser won't ask for the same file twice. It asks
 * nothing of a wallet, because there may be none, and what's wrong may be in there.
 */
export function NotHere() {
  const { online } = useAround()
  const [, go] = useLocation()
  return (
    <Scene title={t`Couldn’t load this`} says="" onBack={() => go('/')}>
      <p className="sc-say">{online ? t`Your money is fine.` : offline()}</p>
      <div className="sc-foot">
        <Button disabled={!online} onClick={() => location.reload()}>
          {t`Try again`}
        </Button>
      </div>
    </Scene>
  )
}
