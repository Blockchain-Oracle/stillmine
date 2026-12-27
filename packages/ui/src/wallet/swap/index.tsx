/** Swapping and bridging on the website and in the extension. The phone's app has pages of its own, under the same names. */
import type { Action } from '@stillmine/core/flow'
import type { ReactNode } from 'react'
import { Redirect } from 'wouter'
import { Card } from './card.tsx'

export const SwapPage = ({ top, step, id }: { top?: ReactNode; step?: string; id?: string }) => (
  <Card {...{ top, step }} on={id} />
)
/** One that was approved, opened from anywhere else. */
export const Follow = ({ of }: { of: Action }) => (
  <Redirect to={`/swap/on/${of.id}`} state={window.history.state ?? { home: true }} replace />
)
