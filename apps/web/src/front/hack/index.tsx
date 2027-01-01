/** The standalone bounty shares the site navigation, language and clock with the front page. */
import '../front.css'
import { InLanguage, withWords } from '@stillmine/ui'
import { lazy, Suspense } from 'react'
import { Head } from '../head.tsx'

const Page = lazy(
  withWords(
    () => import('../rest/dare.tsx'),
    (l) => import(`../rest/locales/more-${l}.po`),
  ),
)

export default function Bounty() {
  return (
    <InLanguage>
      <div className="fr bounty-page" id="top">
        <Head home />
        <Suspense fallback={<main aria-busy />}>
          <Page />
        </Suspense>
      </div>
    </InLanguage>
  )
}
