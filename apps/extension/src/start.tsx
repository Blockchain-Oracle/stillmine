import '@stillmine/ui/styles.css'
import { Coming, followTheme, withWords } from '@stillmine/ui'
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
  const page = document.getElementById('root')
  const root = page && createRoot(page)
  // A site's window is white, or black in the dark, from its first moment.
  if (place !== 'asks') root?.render(<Coming />)
  // Read before the wallet is drawn, so the first thing in that window already names the site.
  const [first] = place === 'asks' ? (await now()).waiting : []
  const { inPlace } = await withWords(() => import('./app.tsx'))()
  root?.render(<StrictMode>{inPlace(place, first)}</StrictMode>)
}
void start(document.body.dataset.place as Place)
