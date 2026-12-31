/** An address by the two ends people compare. A press shows all of it, in fours, and it can be copied from there. */
import { t } from '@lingui/core/macro'
import { useState } from 'react'
import { Caret } from '../../icons/bold.tsx'
import { Check, Copy } from '../../icons.tsx'
import { useCopy, Whole } from '../pieces-more.tsx'
import { ends } from '../swap/sides.ts'

export function Ends({ of, copies = true }: { of: string; copies?: boolean }) {
  const [all, setAll] = useState(false)
  const { copy, is } = useCopy()
  const [head = '', tail = ''] = ends(of).split('…')
  return (
    <span className="en" data-all={all || undefined}>
      <button
        type="button"
        aria-expanded={all}
        aria-label={t`Address, ${ends(of)}`}
        onClick={() => setAll(!all)}
      >
        <span dir="ltr">
          <b>{head}</b>…<b>{tail}</b>
        </span>
        <Caret size={12} />
      </button>
      {all && (
        <span className="en-all">
          <Whole of={of} />
          {copies && (
            <button type="button" onClick={() => void copy(of)}>
              {is === 'copied' ? <Check size={16} /> : <Copy size={16} />}
              <span role="status">
                {is === 'copied' ? t`Copied` : is === 'refused' ? t`Couldn’t copy` : t`Copy`}
              </span>
            </button>
          )}
        </span>
      )}
    </span>
  )
}
