/** Paying on the website and in the extension. The phone's app has pages of its own, under the same names. */
import { useEffect } from 'react'
import { Redirect, useLocation } from 'wouter'
import { ALLOWING, useAllowing } from '../adding/allowing.tsx'
import { useAdding } from '../adding/index.tsx'
import { useMissing } from '../adding/missing.tsx'
import { useWallet } from '../bindings.tsx'
import { Earning } from '../earn/following.tsx'
import { plain } from '../link.ts'
import { useGetting } from '../paid/index.tsx'
import { Sheet } from '../sheet.tsx'
import { Follow } from '../swap/index.tsx'
import { usePaying } from './going.tsx'
import { NotePage } from './note.tsx'
import { useReceipt } from './receipt.tsx'
import { WhoPage } from './who.tsx'
import '../swap/swap.css'
import './send.css'

export const SendPage = ({ step, id }: { step?: string | undefined; id?: string | undefined }) =>
  !step ? (
    <WhoPage />
  ) : step === 'memo' ? (
    <Redirect to="/send/amount" state={{ view: 'memo' }} replace />
  ) : step === 'on' && !id ? (
    <Redirect to="/" replace />
  ) : (
    <NotePage {...{ step }} on={step === 'on' && id ? plain(id) : undefined} />
  )

/** One of a pool or a swap, opened from anywhere. The rest are in the drawer below. */
export function PaymentPage({ id }: { id: string }) {
  const { actions } = useWallet()
  const a = actions.find((x) => x.id === plain(id))
  if (a?.what.kind === 'swap' || a?.what.kind === 'out') return <Follow of={a} />
  return a?.what.kind === 'earn' ? <Earning of={a} what={a.what} /> : null
}
/** Never a page here: it opens over the list it's in. */
export const ReceiptPage = (_: { id: string }) => null

/** A receipt, a payment on its way, something that's being added, or getting paid, in one drawer over whatever page it was opened from. That page stays as it was. */
export function Over({ at }: { at: string }) {
  const [, go] = useLocation()
  const [, kind, name] = /^\/(activity|payment)\/(.+)$/.exec(at) ?? []
  const id = name && plain(name)
  const shut = () => {
    const was: { from?: unknown } | null = window.history.state
    if (typeof was?.from === 'string') window.history.back()
    else if (at === '/items/find') go('/', { replace: true, state: { seeing: 'items' } })
    else go(kind === 'activity' ? '/activity' : (ALLOWING.exec(at)?.[1] ?? '/'), { replace: true })
  }
  const paying = usePaying(kind === 'payment' ? id : undefined, shut)
  const { shown, lost } = useReceipt(kind === 'activity' ? id : undefined, shut)
  const adding = useAdding(at, shut)
  const allowing = useAllowing(at, shut)
  const missing = useMissing(at, shut)
  const getting = useGetting(at, shut)
  useEffect(() => {
    if (lost) go('/activity', { replace: true })
  }, [lost, go])
  return (
    <div className="sw contents">
      <Sheet of={paying ?? shown ?? adding ?? allowing ?? missing ?? getting} onClose={shut} />
    </div>
  )
}
