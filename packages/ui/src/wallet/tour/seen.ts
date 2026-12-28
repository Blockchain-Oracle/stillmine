/** Whether somebody was shown round this wallet yet. Once, on each device. */
import { useSyncExternalStore } from 'react'

const KEY = 'stillmine-tips'

const asked = new Set<() => void>()
const tell = () => {
  for (const f of asked) f()
}
const listen = (f: () => void) => {
  asked.add(f)
  return () => void asked.delete(f)
}

const shown = () => {
  try {
    return localStorage.getItem(KEY) === 'seen'
  } catch {
    // It couldn't be remembered either, and would come back every time.
    return true
  }
}
/** Home may already be open under whatever asked for it. */
export const useShown = () => useSyncExternalStore(listen, shown)
export const seenIt = () => {
  localStorage.setItem(KEY, 'seen')
  tell()
}
/** Home shows them round once it's in front. */
export const again = () => {
  localStorage.removeItem(KEY)
  tell()
}
