import { t } from '@lingui/core/macro'
import { useAround } from '../data.tsx'
import { Button } from '../parts.tsx'
import { Page } from './frame.tsx'
import { offline } from './pieces.tsx'
import { Rest } from './rest.tsx'

/** Loading the whole page again is the only thing that helps: the browser won't ask for the same file twice. */
export function NotHere() {
  const { online } = useAround()
  return (
    <Page title={t`Couldn’t load this`} back="/" rest={<Rest asks />}>
      <p className="wl-say">{online ? t`Your money is fine.` : offline()}</p>
      <div className="wl-foot">
        <Button disabled={!online} onClick={() => location.reload()}>
          {t`Try again`}
        </Button>
      </div>
    </Page>
  )
}
