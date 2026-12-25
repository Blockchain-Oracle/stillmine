/** What the pages outside an open wallet share: their frame, their mark, and asking for the passkey. */

import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import type { Permission } from '@stillmine/core/bring'
import { NETWORKS } from '@stillmine/core/config'
import type { Reason } from '@stillmine/core/flow'
import { PasskeyError, type PasskeyProblem } from '@stillmine/core/keys/passkey'
import { ltr } from '@stillmine/core/say'
import { type Asked, fixOf, passkeyProblem, short, whyOf } from '@stillmine/core/words'
import { type ReactNode, useState } from 'react'
import { ArrowLeft } from '../icons.tsx'
import { useNetwork } from './bindings.tsx'
import { Brand } from './brand.tsx'
import { usePanel } from './frame.tsx'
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
            : t`Couldn’t reach Stellar. Try again.`,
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
}) => {
  const Tag = usePanel().beside ? 'section' : 'main'
  const test = NETWORKS[useNetwork()].friendbot
  return (
    <Tag className="wl-page wl-out">
      <header className="wl-head">
        {onBack && (
          <button type="button" onClick={onBack} aria-label={t`Back`} className="wl-back">
            <ArrowLeft size={24} />
          </button>
        )}
        {name ? <span className="me-auto font-semibold">{name}</span> : !onBack && <Brand />}
        {test && (
          <span className="wl-net">
            <Trans>Test money</Trans>
          </span>
        )}
      </header>
      {children}
    </Tag>
  )
}

/** Who can take what, in one line. */
export const canTake = (p: Permission) => {
  const who = p.name ?? short(p.to)
  const { code } = p
  if (p.of === 'item')
    return code ? t`${who} can take one of your ${code}` : t`${who} can take one of your collectibles`
  if (p.amount !== undefined && code) return t`${who} can take up to ${ltr(`${exact(p.amount)} ${code}`)}`
  if (code) return t`${who} can take any of your ${code}`
  return p.of === 'coin' ? t`${who} can take a coin of yours` : t`${who} can take any of your collectibles`
}
