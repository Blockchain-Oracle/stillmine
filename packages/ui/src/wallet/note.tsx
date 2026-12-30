/** A few words that come out of the plus and go again by themselves: why something can't be done, or how it ended. */
import { useEffect, useSyncExternalStore } from 'react'

let said: { text: string; at: number } | undefined
const tells = new Set<() => void>()
const say = (next: typeof said) => {
  said = next
  for (const tell of tells) tell()
}
export const note = (text: string) => say({ text, at: Date.now() })

const LASTS = 2_600
const onSaid = (tell: () => void) => {
  tells.add(tell)
  return () => void tells.delete(tell)
}
export function Note() {
  const now = useSyncExternalStore(onSaid, () => said)
  useEffect(() => {
    if (!now) return
    const id = setTimeout(() => say(undefined), LASTS)
    return () => clearTimeout(id)
  }, [now])
  return (
    <p className="wl-tells" role="status">
      {now && <span key={now.at}>{now.text}</span>}
    </p>
  )
}
