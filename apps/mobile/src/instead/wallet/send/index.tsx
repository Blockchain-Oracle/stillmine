/** The pages for paying in the phone's app, under the names the shared code asks for. */
import { useState } from 'react'
import {
  OutAmountPage,
  OutCheckPage,
  useThere,
} from '../../../../../../packages/ui/src/wallet/across/out.tsx'
import { plain } from '../../../../../../packages/ui/src/wallet/link.ts'
import { AmountPage } from '../../../../../../packages/ui/src/wallet/pay/amount.tsx'
import { CheckPage } from '../../../../../../packages/ui/src/wallet/pay/check.tsx'
import { Following } from '../../../../../../packages/ui/src/wallet/pay/following.tsx'
import { MemoPage } from '../../../../../../packages/ui/src/wallet/pay/memo.tsx'
import { ReceiptPage as Receipt } from '../../../../../../packages/ui/src/wallet/pay/receipt.tsx'
import { WhoPage } from '../../../../../../packages/ui/src/wallet/pay/who.tsx'

/** Two of its pages are others when it goes to another network. */
function HowMuch() {
  const d = useThere()
  return d ? <OutAmountPage d={d} /> : <AmountPage />
}
function LastLook() {
  const d = useThere()
  // Once it's approved the draft is empty, and the page they read stays until the next one is there.
  const [was, setWas] = useState(d)
  if (d && d !== was) setWas(d)
  return was ? <OutCheckPage d={was} /> : <CheckPage />
}

export const SendPage = ({ step, id }: { step?: string | undefined; id?: string | undefined }) =>
  step === 'on' && id ? (
    <Following id={id} />
  ) : step === 'memo' ? (
    <MemoPage />
  ) : step === 'amount' ? (
    <HowMuch />
  ) : step === 'check' ? (
    <LastLook />
  ) : (
    <WhoPage />
  )
export const PaymentPage = ({ id }: { id: string }) => <Following id={id} />
export const ReceiptPage = ({ id }: { id: string }) => <Receipt id={plain(id)} />
/** Nothing opens over a page here. */
export const Over = (_: { at: string }) => null
