/** One line of a rounded box, in Settings and in Safety. */
import type { ReactNode } from 'react'
import { ChevronRight, type Icon } from '../../icons.tsx'
import { useOpen } from '../frame.tsx'

/** `end`: what's chosen now. A row that goes somewhere ends in an arrow, and one that does something doesn't. */
export function Row({
  Mark,
  name,
  end,
  to,
  onPress,
  disabled,
}: {
  Mark: Icon
  name: string
  end?: ReactNode
  to?: string
  onPress?: () => void
  disabled?: boolean
}) {
  const open = useOpen()
  return (
    <li>
      <button
        type="button"
        className="st-row"
        {...{ disabled }}
        onClick={to ? () => open(to) : onPress}
        aria-haspopup={to ? 'dialog' : undefined}
      >
        <Mark size={20} />
        <b>{name}</b>
        <span className="st-now" role={to ? undefined : 'status'}>
          {end}
        </span>
        {to && <ChevronRight size={18} />}
      </button>
    </li>
  )
}
