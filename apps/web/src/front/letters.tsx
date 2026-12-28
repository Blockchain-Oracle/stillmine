/**
 * A Stellar secret key has 56 letters, and two weeks are 56 times six hours. So the bounty's key is its clock: every six
 * hours one more letter goes out. Before it opens there's no key here at all, only its first letter: they all start with S.
 */
import type { CSSProperties } from 'react'
import { type Bounty, gone } from './bounty.ts'

const ALL = Array.from({ length: 56 }, (_, i) => i)

/** `row`: one after another. Otherwise a column is a day. */
export function Letters({ it, now, row }: { it: Bounty; now: number; row?: boolean }) {
  const past = gone(it, now)
  return ALL.map((i) => {
    const at = row ? i : (i % 14) * 4 + Math.floor(i / 14)
    const letter = it.key?.[i] ?? (i ? undefined : 'S')
    const is = !letter ? 'shut' : it.is === 'moved' || at < Math.floor(past) ? 'out' : 'lit'
    if (row)
      return (
        <i key={i} data-is={is}>
          {letter}
        </i>
      )
    const part = it.is === 'open' && at === Math.floor(past) ? past % 1 : 0
    return (
      <span key={i} className="po-cell" data-is={is} style={{ '--i': i, '--gone': part } as CSSProperties}>
        <i>{letter}</i>
        <b />
      </span>
    )
  })
}
