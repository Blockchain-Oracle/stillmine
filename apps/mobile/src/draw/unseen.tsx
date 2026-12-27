/**
 * Backup words open the wallet for whoever has them. While they're on the screen no picture of it can be taken, and the
 * phone's list of open apps shows none of it.
 */
import * as Screen from 'expo-screen-capture'
import { type ReactNode, useEffect } from 'react'
import { isStill } from './moves.tsx'

const WORDS = 'words'
export function Unseen({ children }: { children: ReactNode }) {
  useEffect(() => {
    // The walk through every state has to photograph them.
    if (__DEV__ && isStill()) return
    const quietly = (did: Promise<unknown>) => void did.catch(() => undefined)
    quietly(Screen.preventScreenCaptureAsync(WORDS))
    quietly(Screen.enableAppSwitcherProtectionAsync(1))
    return () => {
      quietly(Screen.allowScreenCaptureAsync(WORDS))
      quietly(Screen.disableAppSwitcherProtectionAsync())
    }
  }, [])
  return children
}
