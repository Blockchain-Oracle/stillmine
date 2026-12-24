import { webPasskeys } from '@stillmine/core/keys/web'
import { Button, Mark } from '@stillmine/ui'
import { CheckAddress } from '@stillmine/ui/check'
import { lazy, Suspense } from 'react'

const Proof = lazy(async () => {
  const { Proof: Check, sendProof } = await import('@stillmine/ui/proof')
  const report = sendProof(import.meta.env.VITE_API)
  return {
    default: ({ place }: { place: Place }) => (
      <Check surface={place} passkeys={webPasskeys} report={report} />
    ),
  }
})

export type Place = 'Extension popup' | 'Extension side panel' | 'Extension tab'

const openTab = () => chrome.tabs.create({ url: chrome.runtime.getURL('/tab.html') })

async function openPanel() {
  const { id } = await chrome.windows.getCurrent()
  if (id !== undefined) await chrome.sidePanel.open({ windowId: id })
  window.close()
}

export const App = ({ place }: { place: Place }) => (
  <main className="mx-auto grid max-w-md gap-8 p-6">
    <header className="flex items-center justify-between">
      <Mark />
      {place === 'Extension popup' && (
        <span className="flex gap-2">
          <Button quiet className="!w-auto" onClick={openPanel}>
            Side panel
          </Button>
          <Button quiet className="!w-auto" onClick={openTab}>
            Full tab
          </Button>
        </span>
      )}
    </header>
    <CheckAddress />
    <Suspense>
      <Proof place={place} />
    </Suspense>
  </main>
)
