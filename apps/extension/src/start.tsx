import '@stillmine/ui/styles.css'
import { DataProvider, followTheme, withWords } from '@stillmine/ui'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import type { Place } from './app.tsx'

/** The popup, the side panel and the tab are one app in three places. */
export async function start(place: Place) {
  followTheme()
  const { App } = await withWords(() => import('./app.tsx'))()
  const root = document.getElementById('root')
  if (root)
    createRoot(root).render(
      <StrictMode>
        <DataProvider>
          <App place={place} />
        </DataProvider>
      </StrictMode>,
    )
}
