/**
 * What somebody sees before they have a wallet with us. It's built like a page of the wallet: a field with the light on
 * it, a sheet that comes up over it, and a field again.
 */
import './front.css'
import { InLanguage } from '@stillmine/ui'
import { End } from './end.tsx'
import { Questions } from './questions.tsx'
import { Stage } from './stage.tsx'

export default function Front() {
  return (
    <InLanguage>
      <main className="fp">
        <Stage />
        <Questions />
        <End />
      </main>
    </InLanguage>
  )
}
