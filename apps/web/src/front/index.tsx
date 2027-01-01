/**
 * What somebody sees before they have a wallet with us: first what no other Stellar wallet has, then why the key of the
 * address they keep opens nothing, and then everything they're used to.
 */
import './front.css'
import { InLanguage, withWords } from '@stillmine/ui'
import { lazy, Suspense } from 'react'
import { Redirect } from 'wouter'
import { Head } from './head.tsx'
import { Opening } from './opening.tsx'
import { Strip } from './strip.tsx'

const Rest = lazy(
  withWords(
    () => import('./rest/index.tsx'),
    (l) => import(`./rest/locales/more-${l}.po`),
  ),
)

export default function Front() {
  // Keep bookmarks to the original landing-page section working.
  if (location.hash === '#bounty') return <Redirect to="/bounty" replace />
  return (
    <InLanguage>
      <div className="fr" id="top">
        <Strip />
        <Head />
        <main>
          <Opening />
          <Suspense>
            <Rest />
          </Suspense>
        </main>
      </div>
    </InLanguage>
  )
}
