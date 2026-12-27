/** Where on the coloured field the switch was pressed. A phone measures that in its own way. */
import type { NetworkId } from '@stillmine/core/config'
import type { CSSProperties } from 'react'

/** The middle of the half it's going to, measured on the coloured field around it. */
export function middleOf(el: HTMLElement, to: NetworkId): CSSProperties | undefined {
  const field = el.closest('.sc-field')?.getBoundingClientRect()
  if (!field) return undefined
  const { left, top, width, height } = el.getBoundingClientRect()
  const last = (to === 'mainnet') !== (getComputedStyle(el).direction === 'rtl')
  return {
    '--across': `${Math.round(left - field.left + width * (last ? 0.75 : 0.25))}px`,
    '--at': `${Math.round(top - field.top + height / 2)}px`,
  } as CSSProperties
}
