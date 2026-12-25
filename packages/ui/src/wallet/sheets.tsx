/** Everything that opens in the drawer. */
import type { Row } from '@stillmine/core/read/rows'
import { Sheet } from './drawer.tsx'
import { Receipt } from './receipt.tsx'
import { Wallets } from './wallets.tsx'

export type Showing = { kind: 'receipt'; row: Row } | { kind: 'wallets' }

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
      {s?.kind === 'receipt' ? <Receipt row={s.row} close={close} /> : s && <Wallets close={close} />}
    </Sheet>
  )
}
