import { t } from '@lingui/core/macro'
import { PasskeyError } from '@stillmine/core/keys/passkey'
import { passkeyProblem } from '@stillmine/core/words'
import { useState } from 'react'
import { useAroundWallet } from './bindings.tsx'

/** Fetches money home from a one-time address, with the passkey. */
export function useBringBack() {
  const { wallet } = useAroundWallet()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  /** Only the key that made that address can move what's in it. */
  const [elsewhere, setElsewhere] = useState(false)
  const bring = async (s: Parameters<typeof wallet.fetchBack>[0]) => {
    setBusy(true)
    setProblem(undefined)
    try {
      const ok = await wallet.fetchBack(s)
      if (!ok) setElsewhere(true)
      return ok
    } catch (e) {
      setProblem(
        e instanceof PasskeyError
          ? passkeyProblem(e.problem, 'change')
          : t`Couldn’t reach Stellar. Try again.`,
      )
      return false
    } finally {
      setBusy(false)
    }
  }
  return { busy, problem, elsewhere, bring }
}
