/** Everybody they know, on a page of their own. One person opens in the drawer over it. */
import { t } from '@lingui/core/macro'
import { Everyone } from './everyone.tsx'
import { useBack, useReadTo } from './frame.tsx'
import { Bar } from './send/bar.tsx'

export function PeoplePage() {
  const page = useReadTo()
  const back = useBack('/')
  return (
    <main className="sc sw py" ref={page}>
      <Bar title={t`People`} onBack={back} />
      <div className="sw-main">
        <Everyone />
      </div>
    </main>
  )
}

/** Never a page here: it opens over the one they're on. The phone's app has pages for it. */
export const PersonPage = (_: { address: string; edits?: boolean }) => null
