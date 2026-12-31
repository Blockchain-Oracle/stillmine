/** Paying on the website and in the extension. The phone's app has pages of its own, under the same names. */
import { useEffect } from 'react'
import { Redirect, useLocation } from 'wouter'
import { leave, pageUnder, way } from '../above.ts'
import { useAllowing } from '../adding/allowing.tsx'
import { useAdding } from '../adding/index.tsx'
import { useMissing } from '../adding/missing.tsx'
import { useWallet } from '../bindings.tsx'
import { earnMade } from '../earn/at.ts'
import { useEarning } from '../earn/index.tsx'
import { useFinding } from '../find/index.tsx'
import { plain } from '../link.ts'
import { useGetting } from '../paid/index.tsx'
import { perpAt } from '../perps/at.ts'
import { usePerson } from '../person/index.tsx'
import { useGuarding } from '../protection/drawer.tsx'
import { roundAt } from '../rounds/at.ts'
import { useSetting } from '../settings/drawer.tsx'
import { Sheet } from '../sheet.tsx'
import { useSiting } from '../sites/drawer.tsx'
import { Follow } from '../swap/index.tsx'
import { useTopUp } from '../topup/index.tsx'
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

/** A swap, opened from anywhere. The rest are in the drawer below. */
export function PaymentPage({ id }: { id: string }) {
  const { actions } = useWallet()
  const a = actions.find((x) => x.id === plain(id))
  // It's looked at on its round's page, and as long as it isn't in, that page shows how it goes.
  if (a?.what.kind === 'bet') {
    const { round, side } = a.what
    return <Redirect to={roundAt(round)} state={a.state === 'done' ? {} : { side, made: a.id }} replace />
  }
  // The same for a long or a short.
  if (a?.what.kind === 'trade') {
    const { on, long } = a.what
    return <Redirect to={perpAt(on)} state={a.state === 'done' ? {} : { long, made: a.id }} replace />
  }
  if (a?.what.kind === 'earn') return <Redirect to="/earn" state={earnMade({ ...a, what: a.what })} replace />
  return a?.what.kind === 'swap' || a?.what.kind === 'out' ? <Follow of={a} /> : null
}
/** Never a page here: it opens over the list it's in. */
export const ReceiptPage = (_: { id: string }) => null

/** A receipt, a payment on its way, a person, something that's being added, getting paid, adding money, lending and borrowing, what opens the wallet, another site, or a choice from Settings, in one drawer over whatever page it was opened from. That page stays as it was. */
export function Over({ at }: { at: string }) {
  const [, go] = useLocation()
  const [, kind, name] = /^\/(activity|payment)\/(.+)$/.exec(at) ?? []
  const id = name && plain(name)
  const shut = () => {
    if (leave()) return
    if (at === '/items/find') go('/', { replace: true, state: { seeing: 'items' } })
    else go(pageUnder(at), { replace: true })
  }
  const followed = kind === 'payment' ? id : undefined
  const earning = useEarning(at)
  const paying = usePaying(followed, shut)
  const { shown, lost } = useReceipt(kind === 'activity' ? id : undefined, shut)
  const adding = useAdding(at, shut)
  const allowing = useAllowing(at, shut)
  const missing = useMissing(at, shut)
  const getting = useGetting(at, shut)
  const topping = useTopUp(at, shut)
  const person = usePerson(at, shut)
  const setting = useSetting(at, shut)
  const guarding = useGuarding(at, shut)
  const siting = useSiting(at, shut)
  const finding = useFinding(at)
  useEffect(() => {
    if (lost) go('/activity', { replace: true })
  }, [lost, go])
  const now =
    earning ??
    paying ??
    shown ??
    adding ??
    allowing ??
    missing ??
    person ??
    setting ??
    guarding ??
    siting ??
    finding ??
    getting ??
    topping
  /** Opened from what was in the drawer before it, so there's a way back to that. */
  const nested = way().under !== undefined
  return (
    <div className="sw contents">
      <Sheet
        of={now && nested && !now.onBack && !now.last ? { ...now, onBack: () => window.history.back() } : now}
        stays={!!now?.stays}
        onClose={now?.onShut ?? shut}
      />
    </div>
  )
}
