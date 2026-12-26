import '@stillmine/ui/styles.css'
import { followTheme, withWords } from '@stillmine/ui'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { fromAddress, keepPlace } from './place.ts'
import { now } from './sites/kept.ts'

/** The popup, the side panel, the full tab and the small window for sites are one wallet in four places. */
export type Place = 'popup' | 'panel' | 'tab' | 'asks'

async function start(place: Place) {
  followTheme()
  if (place === 'popup') keepPlace()
  if (place === 'tab') fromAddress()
  // Read before anything is drawn, so the first thing in that window already names the site.
  const [first] = place === 'asks' ? (await now()).waiting : []
  const { inPlace } = await withWords(() => import('./app.tsx'))()
  const root = document.getElementById('root')
  if (root)
    createRoot(root).render(<StrictMode>{inPlace(place, first && new URL(first.origin).host)}</StrictMode>)
}
void start(document.body.dataset.place as Place)
