/** The demo at /demo: our front page's strip and header, and the page itself with the words of what's further down there. */
import './front.css'
import { InLanguage, withWords } from '@stillmine/ui'
import { lazy, Suspense } from 'react'
import { Head } from './head.tsx'
import { Strip } from './strip.tsx'

const Page = lazy(
  withWords(
    () => import('./rest/demo.tsx'),
    (l) => import(`./rest/locales/more-${l}.po`),
  ),
)

export default function Demo() {
  return (
    <InLanguage>
      <div className="fr" id="top">
        <Strip />
        <Head home />
        <Suspense fallback={<main className="dm-soon" aria-busy />}>
          <Page />
        </Suspense>
      </div>
    </InLanguage>
  )
}
