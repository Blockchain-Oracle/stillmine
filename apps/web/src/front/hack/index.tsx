/** The $500 bounty at /bounty: our front page's header, and the page itself with its own words. */
import '../front.css'
import { InLanguage, withWords } from '@stillmine/ui'
import { lazy, Suspense } from 'react'
import { useBounty } from '../bounty.ts'
import { Head } from '../head.tsx'
import { useDark } from '../pic.tsx'

const Page = lazy(
  withWords(
    () => import('./page.tsx'),
    (l) => import(`./locales/bounty-${l}.po`),
  ),
)

export default function Hack() {
  // Asked here, so the answer is on its way while the page itself still comes.
  const [it, dark] = [useBounty(), useDark()]
  return (
    <InLanguage>
      <div className="fr" id="top">
        <Head home />
        <Suspense fallback={<main className="hack-soon" aria-busy />}>
          <Page it={it} dark={dark} />
        </Suspense>
      </div>
    </InLanguage>
  )
}
