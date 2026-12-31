/** One step on the way to words on paper, or out of here: a picture, what it is in one line, and one thing to press. */
import type { ReactNode, Ref } from 'react'
import { useSaved } from '../bindings.tsx'
import { Gate } from '../gate/gate.tsx'
import { Wrong } from '../pieces-more.tsx'
import './safety.css'

export function Step({
  is,
  title,
  says,
  art,
  parts,
  onBack,
  wrong,
  acts,
  end,
  children,
}: {
  /** Which step it is. Another one starts again from its top. */
  is: string
  title: string
  says?: ReactNode
  art: ReactNode
  /** How many questions there are, and which one this is. */
  parts?: { of: number; at: number }
  onBack?: (() => void) | undefined
  /** What went wrong, right above what to press. */
  wrong?: ReactNode
  acts: ReactNode
  /** Where what has to be read ends. */
  end?: Ref<HTMLSpanElement>
  /** More to read, or to choose from. */
  children?: ReactNode
}) {
  const { owner } = useSaved()
  return (
    <Gate
      plain
      {...{ of: owner, step: is, title, says, art, parts, onBack }}
      much={!!children}
      {...(end && { end })}
      acts={
        <>
          <Wrong>{wrong}</Wrong>
          {acts}
        </>
      }
    >
      {children && <div className="gt-body">{children}</div>}
    </Gate>
  )
}
