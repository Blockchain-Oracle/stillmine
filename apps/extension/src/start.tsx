import '@stillmine/ui/styles.css'
import { DataProvider, followTheme } from '@stillmine/ui'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App, type Place } from './app.tsx'

/** The popup, the side panel and the tab are one app in three places. */
export function start(place: Place) {
  followTheme()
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
