/** Everything that opens in the drawer. */
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import type { What } from '@stillmine/core/flow'
import { holdings } from '@stillmine/core/read/holdings'
import type { Row } from '@stillmine/core/read/rows'
import { useHome, useSaved, useWallet } from './bindings.tsx'
import { writeDraft } from './draft.ts'
import { Sheet, SheetTitle } from './drawer.tsx'
import { Following, Review } from './pay.tsx'
import { exact, Logo } from './pieces.tsx'
import { Receipt } from './receipt.tsx'
import { Wallets } from './wallets.tsx'

export type Showing =
  | { kind: 'review'; what: What }
  | { kind: 'action'; id: string }
  | { kind: 'receipt'; row: Row }
  | { kind: 'pick' }
  | { kind: 'wallets' }

export interface In {
  show: (s: Showing) => void
  close: () => void
  /** Keeps the drawer open while closing it would lose something. */
  hold: (held: boolean) => void
}

export interface Shown {
  showing: Showing
  open: boolean
}
export default function Sheets({
  sheet,
  held,
  onClosed,
  ...p
}: In & { sheet?: Shown; held: boolean; onClosed: () => void }) {
  const s = sheet?.showing
  return (
    <Sheet open={!!sheet?.open} held={held} onClose={p.close} onClosed={onClosed}>
      {s && <SheetFor key={s.kind + ('id' in s ? s.id : '')} showing={s} {...p} />}
    </Sheet>
  )
}

function SheetFor({ showing: s, ...p }: { showing: Showing } & In) {
  switch (s.kind) {
    case 'review':
      return <Review what={s.what} {...p} />
    case 'action':
      return <Following id={s.id} {...p} />
    case 'receipt':
      return <Receipt row={s.row} {...p} />
    case 'pick':
      return <Pick {...p} />
    case 'wallets':
      return <Wallets {...p} />
  }
}

function Pick({ close }: In) {
  const { id } = useSaved()
  const { actions } = useWallet()
  const { data: home } = useHome()
  const list = home ? holdings(home, actions).filter((h) => h.free > 0n) : []
  return (
    <>
      <SheetTitle>{t`Send which coin?`}</SheetTitle>
      <ul className="mt-3">
        {list.map((h) => (
          <li key={h.id}>
            <button
              type="button"
              className="wl-row"
              onClick={() => {
                writeDraft(id, { coin: h.id, amount: '' })
                close()
              }}
            >
              <Logo id={h.id} code={h.code} />
              <span className="wl-name">
                {h.name}
                <small>
                  <Trans>
                    {exact(h.free)} {h.code} to spend
                  </Trans>
                </small>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}
