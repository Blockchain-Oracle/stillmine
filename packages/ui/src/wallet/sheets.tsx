/** Everything that opens in the drawer. */
import { Sheet } from './drawer.tsx'
import { Wallets } from './wallets.tsx'

export type Showing = 'wallets'

export interface In {
  close: () => void
}

export interface Shown {
  showing: Showing
  open: boolean
}
export default function Sheets({ sheet, onClosed, close }: In & { sheet?: Shown; onClosed: () => void }) {
  const s = sheet?.showing
  return (
    <Sheet open={!!sheet?.open} onClose={close} onClosed={onClosed}>
      {s === 'wallets' && <Wallets close={close} />}
    </Sheet>
  )
}
