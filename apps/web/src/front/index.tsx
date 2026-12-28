/**
 * What somebody sees before they have a wallet with us. A face in lines is an ordinary address, and one that's filled
 * with its colour is quantum-safe: here, and on the wallet's own first page.
 */
import './front.css'
import { InLanguage } from '@stillmine/ui'
import { lazy, Suspense, useRef } from 'react'
import { Head } from './head.tsx'
import { Open } from './open.tsx'
import { Stage } from './stage.tsx'
import { calm } from './start.tsx'

const Rest = lazy(() => import('./rest.tsx'))

export default function Front() {
  const inside = useRef<HTMLElement>(null)
  return (
    <InLanguage>
      <Head />
      <main className="fr">
        <Open onLook={() => inside.current?.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth' })} />
        <Stage at={inside} />
        <Suspense>
          <Rest />
        </Suspense>
      </main>
    </InLanguage>
  )
}
