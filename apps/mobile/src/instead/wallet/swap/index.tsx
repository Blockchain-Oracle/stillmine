/** The pages for swapping in the phone's app, under the names the shared code asks for. */
import type { Action } from '@stillmine/core/flow'
import type { ReactNode } from 'react'
import { Redirect } from 'wouter'
import { Leaving } from '../../../../../../packages/ui/src/wallet/across/leaving.tsx'
import { SwapPage as Amount } from '../../../../../../packages/ui/src/wallet/swap/amount.tsx'
import { SwapCheckPage } from '../../../../../../packages/ui/src/wallet/swap/check.tsx'
import { Swapping } from '../../../../../../packages/ui/src/wallet/swap/following.tsx'

export const SwapPage = ({ top, step, id }: { top?: ReactNode; step?: string; id?: string }) =>
  step === 'on' && id ? (
    <Redirect to={`/payment/${id}`} replace />
  ) : step === 'check' ? (
    <SwapCheckPage />
  ) : (
    <Amount top={top} />
  )
export const Follow = ({ of: a }: { of: Action }) =>
  a.what.kind === 'swap' ? (
    <Swapping of={a} what={a.what} />
  ) : a.what.kind === 'out' ? (
    <Leaving of={a} what={a.what} />
  ) : null
