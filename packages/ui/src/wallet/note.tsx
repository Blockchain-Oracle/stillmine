/** A few words that come out of the plus and go again by themselves: why something can't be done, or how it ended. */
import { type CSSProperties, type ReactNode, useEffect, useSyncExternalStore } from 'react'

interface More {
  /** A logo before the words. */
  mark: ReactNode
  tone?: 'won' | undefined
  /** It leads somewhere. */
  onPress: () => void
}
interface Said {
  text: ReactNode
  at: number
  more?: More | undefined
}
let said: Said | undefined
const tells = new Set<() => void>()
const say = (next: typeof said) => {
  said = next
  for (const tell of tells) tell()
}
export const note = (text: ReactNode, more?: More) => say({ text, at: Date.now(), more })

/** Milliseconds it stays. News of theirs is read more slowly than a word about a button. */
const [LASTS, READS] = [2_600, 6_000]
const onSaid = (tell: () => void) => {
  tells.add(tell)
  return () => void tells.delete(tell)
}
export function Note() {
  const now = useSyncExternalStore(onSaid, () => said)
  const ms = now?.more ? READS : LASTS
  useEffect(() => {
    if (!now) return
    const id = setTimeout(() => say(undefined), Math.max(0, now.at + ms - Date.now()))
    return () => clearTimeout(id)
  }, [now, ms])
  const lasts = { '--lasts': `${ms}ms` } as CSSProperties
  const { more } = now ?? {}
  return (
    <div className="wl-tells" role="status">
      {now &&
        (more ? (
          <button
            key={now.at}
            type="button"
            data-won={more.tone === 'won' || undefined}
            style={lasts}
            onClick={() => [say(undefined), more.onPress()]}
          >
            {more.mark}
            <span>{now.text}</span>
          </button>
        ) : (
          <span key={now.at} style={lasts}>
            {now.text}
          </span>
        ))}
    </div>
  )
}
