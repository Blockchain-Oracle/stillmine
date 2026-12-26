/**
 * Asking for the passkey from a popup or a side panel. Some browsers close a popup the moment their question comes up,
 * and in some it never comes. Both are noticed here, and both lead to the full tab, where it always works.
 */
import { PasskeyError, type Passkeys } from '@stillmine/core/keys/passkey'
import { webPasskeys } from '@stillmine/core/keys/web'
import { Slow } from '@stillmine/ui/extension'
import { useAroundWallet } from '@stillmine/ui/wallet'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { useLocation } from 'wouter'
import type { Place } from './start.tsx'

/** Set while a question is out. Found again by the next popup, it means that the last one didn't outlive it. */
const ASKING = 'stillmine-asking'
const DAY = 86_400_000
/** Longer than anybody needs to see that something is asking them. */
const SLOW = 8_000
/** A question takes the keyboard away from this page. If that happened it's there, and somebody may be looking for a key. */
const THERE = 45_000

let since: number | undefined
const watchers = new Set<() => void>()
const tell = (at?: number) => {
  since = at
  for (const w of watchers) w()
}
/** The full tab, on the page that asked. */
let away: (() => void) | undefined

export function passkeysIn(place: Place): Passkeys {
  if (place === 'tab' || place === 'asks') return webPasskeys
  const died = place === 'popup' && Date.now() - Number(localStorage.getItem(ASKING) ?? 0) < DAY
  const asks =
    <A extends unknown[], T>(ask: (...a: A) => Promise<T>) =>
    async (...a: A): Promise<T> => {
      if (died && away) {
        away()
        throw new PasskeyError('cancelled')
      }
      if (place === 'popup') localStorage.setItem(ASKING, String(Date.now()))
      tell(Date.now())
      try {
        return await ask(...a)
      } finally {
        localStorage.removeItem(ASKING)
        tell()
      }
    }
  return { ...webPasskeys, create: asks(webPasskeys.create), read: asks(webPasskeys.read) }
}

export function Prompted() {
  const { extension } = useAroundWallet()
  const [at] = useLocation()
  const asked = useSyncExternalStore(
    (f) => {
      watchers.add(f)
      return () => watchers.delete(f)
    },
    () => since,
  )
  const [slow, setSlow] = useState<number>()
  useEffect(() => {
    away = () => extension?.tab(at)
  }, [extension, at])
  useEffect(() => {
    if (!asked) return
    const id = setInterval(() => {
      if (Date.now() - asked > (document.hasFocus() ? SLOW : THERE)) setSlow(asked)
    }, 1_000)
    return () => clearInterval(id)
  }, [asked])
  if (!asked || slow !== asked) return null
  return <Slow onTab={() => extension?.tab(at)} onClose={() => setSlow(undefined)} />
}
