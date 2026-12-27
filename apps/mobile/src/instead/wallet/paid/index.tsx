/** The pages for getting paid in the phone's app, under the name the shared code asks for. */
import { AskLinkPage, AskPage } from '../../../../../../packages/ui/src/wallet/pay/ask.tsx'
import { ReceivePage } from '../../../../../../packages/ui/src/wallet/receive.tsx'

export const GetPaidPage = ({ step }: { step?: string | undefined }) =>
  step === 'link' ? <AskLinkPage /> : step === 'ask' ? <AskPage /> : <ReceivePage />
