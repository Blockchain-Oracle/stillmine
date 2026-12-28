import { t } from '@lingui/core/macro'
import { useLocation } from 'wouter'
import { Adrift } from '../coming.tsx'
import { useAround } from '../data.tsx'
import { Button } from '../parts.tsx'
import { Back } from './back.tsx'
import { Title } from './frame.tsx'

/**
 * Loading the whole page again is the only thing that helps: the browser won't ask for the same file twice. It asks
 * nothing of a wallet, because there may be none, and what's wrong may be in there.
 */
export function NotHere() {
  const { online } = useAround()
  const [, go] = useLocation()
  return (
    <main className="sc sc-plain">
      <header className="sc-top !px-3.5">
        <Back onBack={() => go('/')} />
      </header>
      <Adrift
        title={<Title className="">{online ? t`Couldn’t load this` : t`You’re offline`}</Title>}
        says={online ? t`Your money is fine.` : t`Your money is fine. It works again once you’re online.`}
      >
        <Button disabled={!online} onClick={() => location.reload()}>
          {t`Try again`}
        </Button>
      </Adrift>
    </main>
  )
}
