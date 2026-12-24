/** What the pages outside an open wallet share: their frame, their mark, and asking for the passkey. */
import type { Permission } from '@stillmine/core/bring'
import { NETWORKS } from '@stillmine/core/config'
import type { Reason } from '@stillmine/core/flow'
import { PasskeyError, type PasskeyProblem } from '@stillmine/core/keys/passkey'
import { type Asked, fixOf, passkeyProblem, short, whyOf } from '@stillmine/core/words'
import { type ReactNode, useState } from 'react'
import { ArrowLeft } from '../icons.tsx'
import { useNetwork } from './bindings.tsx'
import { exact } from './pieces.tsx'

/** Runs something that asks for the passkey, and says what went wrong in its own words. */
export function usePasskey() {
  /** What was pressed, so the button that was pressed is the one that waits. */
  const [busy, setBusy] = useState<Asked>()
  const [problem, setProblem] = useState<string>()
  /** Comes back with the passkey's own trouble, if that's what it was. */
  const ask = async (asked: Asked, work: () => Promise<unknown>): Promise<PasskeyProblem | undefined> => {
    setBusy(asked)
    setProblem(undefined)
    try {
      await work()
    } catch (e) {
      const why = e instanceof PasskeyError ? e.problem : undefined
      const { reason } = e as { reason?: Reason }
      setProblem(
        why
          ? passkeyProblem(why, asked)
          : reason
            ? `${whyOf(reason)}. ${fixOf(reason) ?? ''}`.trim()
            : 'Couldn’t reach Stellar. Try again.',
      )
      return why
    } finally {
      setBusy(undefined)
    }
    return undefined
  }
  return { busy, problem, ask, say: setProblem }
}

export const Around = ({
  onBack,
  name,
  children,
}: {
  onBack?: () => void
  /** Beside the arrow only when it's given. */
  name?: string
  children: ReactNode
}) => (
  <main className="wl-page">
    <header className="wl-head">
      {onBack && (
        <button type="button" onClick={onBack} aria-label="Back" className="wl-back">
          <ArrowLeft size={24} />
        </button>
      )}
      {(name || !onBack) && <span className="mr-auto font-semibold">{name ?? 'Stillmine'}</span>}
      {NETWORKS[useNetwork()].friendbot && <span className="wl-net">Test money</span>}
    </header>
    {children}
  </main>
)

export const Mark = ({ asks, children }: { asks?: boolean; children: ReactNode }) => (
  <span className="wl-badge mt-10" data-asks={asks || undefined}>
    {children}
  </span>
)

/** Who can take what, in one line. */
export const canTake = (p: Permission) => {
  const what = p.code ?? (p.of === 'coin' ? 'a coin' : 'collectibles')
  const how =
    p.of === 'item'
      ? `one of your ${what}`
      : p.amount !== undefined
        ? `up to ${exact(p.amount)} ${what}`
        : `any of your ${what}`
  return `${p.name ?? short(p.to)} can take ${how}`
}
