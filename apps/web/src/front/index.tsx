/**
 * What somebody sees before they have a wallet with us. Every wallet hides its secret key, because whoever has it has the
 * money. Ours opens nothing, and that's what this page tells: with three devices, one key and the two lines of our mark.
 */
import './front.css'
import { InLanguage, withWords } from '@stillmine/ui'
import { lazy, Suspense } from 'react'
import { Head } from './head.tsx'
import { Strip } from './strip.tsx'
import { Tale } from './tale.tsx'

const Rest = lazy(
  withWords(
    () => import('./rest/index.tsx'),
    (l) => import(`./rest/locales/more-${l}.po`),
  ),
)

export default function Front() {
  return (
    <InLanguage>
      <div className="fr" id="top">
        <Strip />
        <Head />
        <main>
          <Tale />
          <Suspense>
            <Rest />
          </Suspense>
        </main>
      </div>
    </InLanguage>
  )
}
