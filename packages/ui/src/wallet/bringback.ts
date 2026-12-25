import { t } from '@lingui/core/macro'
import { PasskeyError } from '@stillmine/core/keys/passkey'
import { passkeyProblem } from '@stillmine/core/words'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useAroundWallet, useSaved } from './bindings.tsx'
import { useWhileHere } from './frame.tsx'

/** Fetches money home from a one-time address, with the passkey. */
export function useBringBack() {
  const { wallet } = useAroundWallet()
  const { network, owner } = useSaved()
  const cache = useQueryClient()
  const here = useWhileHere()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  /** Only the key that made that address can move what's in it. */
  const [elsewhere, setElsewhere] = useState(false)
  /** `true` only when it's home and they're still on the page that asked. */
  const bring = async (s: Parameters<typeof wallet.fetchBack>[0]) => {
    const page = here()
    setBusy(true)
    setProblem(undefined)
    try {
      const ok = await wallet.fetchBack(s, page)
      if (!ok) setElsewhere(true)
      return ok && !page.aborted
    } catch (e) {
      setProblem(
        e instanceof PasskeyError
          ? passkeyProblem(e.problem, 'change')
          : t`Couldn’t reach Stellar. Try again.`,
      )
      return false
    } finally {
      setBusy(false)
      // Whatever we heard, the list may be wrong about it by now.
      void cache.invalidateQueries({ queryKey: [network, owner, 'home'] })
    }
  }
  return { busy, problem, elsewhere, bring }
}
