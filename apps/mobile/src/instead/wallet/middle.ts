/** Where on the coloured field the switch was pressed: it knows that itself, once it's laid out. */
import type { NetworkId } from '@stillmine/core/config'
import type { CSSProperties } from 'react'

export interface Pressed {
  middle(to: NetworkId): CSSProperties | undefined
}
export const middleOf = (el: unknown, to: NetworkId) => (el as Pressed).middle(to)
