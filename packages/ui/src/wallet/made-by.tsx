/** A name, and who's really behind it: names can be copied, so the whole address opens in the row, with its public record. */
import { t } from '@lingui/core/macro'
import type { ReactNode } from 'react'
import { Caret } from '../icons/bold.tsx'
import { Tick } from '../icons/bold-more.tsx'
import { Copy, LinkExternal } from '../icons.tsx'
import { useSaved } from './bindings.tsx'
import { addressOf, useCopy, Whole } from './pieces-more.tsx'

export function MadeBy({
  name,
  by,
  of,
  open,
  onOpen,
  children,
}: {
  name: string
  by: string
  /** Their address, or the collection's. */
  of: string
  open: boolean
  onOpen: (is: boolean) => void
  /** What else is worth knowing about them. */
  children?: ReactNode
}) {
  const { network } = useSaved()
  const { copy, is } = useCopy()
  return (
    <li>
      <button type="button" className="cn-line" aria-expanded={open} onClick={() => onOpen(!open)}>
        <span>{name}</span>
        <b dir="auto">{by}</b>
        <Caret size={16} />
      </button>
      <div className="pk-fold" data-open={open || undefined} inert={!open}>
        <div>
          <div className="cn-maker">
            <Whole of={of} />
            {children}
            <div>
              <button type="button" onClick={() => void copy(of)}>
                {is === 'copied' ? <Tick size={16} /> : <Copy size={16} />}
                <span role="status">
                  {is === 'copied' ? t`Copied` : is === 'refused' ? t`Couldn’t copy` : t`Copy address`}
                </span>
              </button>
              <a href={addressOf(network, of)} target="_blank" rel="noreferrer">
                {t`Public record`} <LinkExternal size={16} />
              </a>
            </div>
          </div>
        </div>
      </div>
    </li>
  )
}
