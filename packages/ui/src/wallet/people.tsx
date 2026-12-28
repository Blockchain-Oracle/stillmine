/** Everybody they know, on a page of their own. One person opens in the drawer over it. */
import { t } from '@lingui/core/macro'
import type { ReactNode } from 'react'
import { useNetwork } from './bindings.tsx'
import { Everyone } from './everyone.tsx'
import { Title, useBack, useReadTo, useWide } from './frame.tsx'
import { Bar } from './send/bar.tsx'

/** `top`: on a computer it's one of the wallet's own pages, with the account and the row above it. */
export function PeoplePage({ top }: { top?: ReactNode }) {
  const page = useReadTo()
  const back = useBack('/')
  const wide = useWide()
  const network = useNetwork()
  return (
    <main className="sc sw py" ref={page}>
      {wide ? <header className="sc-top sw-top">{top}</header> : <Bar title={t`People`} onBack={back} />}
      <div className="sw-main">
        {wide && (
          <div className="sw-title">
            <Title className="">{t`People`}</Title>
            {network === 'testnet' && <span>{t`Testnet`}</span>}
          </div>
        )}
        <Everyone />
      </div>
    </main>
  )
}

/** Never a page here: it opens over the one they're on. The phone's app has pages for it. */
export const PersonPage = (_: { address: string; edits?: boolean }) => null
