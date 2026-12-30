/** The two rows of words over a list: which kind of thing, and which of those. Both slide sideways when they don't fit. */
import { useEffect, useRef } from 'react'
import { useSlide } from '../slide.ts'

const isStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches
/** The picked one is always in sight, with the one before it. */
function useInSight(picked: string, find: string) {
  const strip = useRef<HTMLDivElement>(null)
  const came = useRef(false)
  // biome-ignore lint/correctness/useExhaustiveDependencies: when another one is picked
  useEffect(() => {
    const now = strip.current?.querySelector<HTMLElement>(find)
    if (now) {
      const behavior = came.current && !isStill() ? 'smooth' : 'auto'
      strip.current?.scrollTo({ left: now.offsetLeft - 80, behavior })
    }
    came.current = true
  }, [picked, find])
  return strip
}

type Word<T extends string> = readonly [id: T, word: string]

/** Each kind is a page of its own, so Back goes through them. */
export function Kinds<T extends string>({
  name,
  all,
  now,
  onPick,
}: {
  name: string
  all: readonly Word<T>[]
  now: T
  onPick: (id: T) => void
}) {
  const strip = useInSight(now, '[aria-current]')
  useSlide(strip, '[aria-current]', now + all.map(([, word]) => word).join())
  return (
    <nav className="ex-kinds" aria-label={name}>
      <div ref={strip}>
        <i />
        {all.map(([id, word]) => (
          <button
            key={id}
            type="button"
            aria-current={id === now ? 'page' : undefined}
            onClick={() => onPick(id)}
          >
            {word}
          </button>
        ))}
      </div>
    </nav>
  )
}

export function Subs<T extends string>({
  name,
  all,
  now,
  onPick,
}: {
  name: string
  all: readonly Word<T>[]
  now: T
  onPick: (id: T) => void
}) {
  const strip = useInSight(now, '[aria-pressed="true"]')
  return (
    <fieldset className="ex-subs" aria-label={name}>
      <div ref={strip}>
        {all.map(([id, word]) => (
          <button key={id} type="button" aria-pressed={id === now} data-t={word} onClick={() => onPick(id)}>
            {word}
          </button>
        ))}
      </div>
    </fieldset>
  )
}
