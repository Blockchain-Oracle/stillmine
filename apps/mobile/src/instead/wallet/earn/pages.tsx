/** Each thing the pool can do has pages of its own in the phone's app, under the name the shared code asks for. */
import { Redirect } from 'wouter'
import { EarnAmountPage } from '../../../../../../packages/ui/src/wallet/earn/phone/how-much.tsx'
import { CollectPage, EarnCheckPage } from '../../../../../../packages/ui/src/wallet/earn/phone/last-look.tsx'
import type { Does } from '../../../../../../packages/ui/src/wallet/earn/words.ts'

const TYPED: readonly string[] = ['lend', 'take-out', 'borrow', 'pay-back', 'put-down', 'take-back']
const isDoes = (does: string): does is Does => TYPED.includes(does)

export const EarnDoes = ({ does, step }: { does: string; step?: string | undefined }) =>
  does === 'collect' ? (
    <CollectPage />
  ) : !isDoes(does) ? (
    <Redirect to="/earn" replace />
  ) : step === 'check' ? (
    <EarnCheckPage key={does} does={does} />
  ) : (
    <EarnAmountPage key={does} does={does} />
  )
