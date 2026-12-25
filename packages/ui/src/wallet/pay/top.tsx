/** What stands on the field while paying. It's in one place, and one size, from the first digit to the end. */
import { t } from '@lingui/core/macro'
import type { What } from '@stillmine/core/flow'
import { parseAmount } from '@stillmine/core/send/check'
import type { ReactNode } from 'react'
import { useSaved } from '../bindings.tsx'
import { type Draft, useDraft } from '../draft.ts'
import { codeOf, exact, Thumb } from '../pieces.tsx'
import { useStands } from '../protection/own.tsx'
import { Coins, Scene } from '../scene.tsx'
import { MoneyAt } from '../theirs-money.tsx'
import { usePayee, useWorth } from './payee.ts'

/** The amount, or the collectible's picture. */
export const Held = ({ of: w }: { of: What }) =>
  w.kind === 'give' ? <Thumb item={w.item} big /> : <Coins amount={exact(w.amount)} code={w.coin.code} />

const written = (d: Draft): What =>
  d.item
    ? { kind: 'give', item: d.item, to: d.to }
    : {
        ...{ kind: 'send', to: d.to, coin: { id: d.coin, code: codeOf(d.coin) } },
        amount: `${parseAmount(d.amount) ?? 0n}`,
      }

/**
 * The questions before there's an amount: whose money it is, and how much there is. `set`: the amount was chosen
 * already, so that's what stands there, the same as on the page before.
 */
export function Asking({
  set,
  step,
  onBack,
  children,
}: {
  set?: boolean
  step: string
  onBack: () => void
  children: ReactNode
}) {
  const { id, network, owner, name } = useSaved()
  const d = useDraft(id)
  const state = useStands()
  const who = usePayee(d)
  const worth = useWorth()
  if (!d.item && !(set && d.amount))
    return (
      <Scene
        {...{ state, step, onBack }}
        above={name}
        held={<MoneyAt {...{ network, owner }} />}
        says={state ? undefined : ''}
      >
        {children}
      </Scene>
    )
  const what = written(d)
  return (
    <Scene
      above={d.to ? t`To ${who}` : ''}
      held={<Held of={what} />}
      says={worth(what)}
      {...{ state, step, onBack }}
    >
      {children}
    </Scene>
  )
}
