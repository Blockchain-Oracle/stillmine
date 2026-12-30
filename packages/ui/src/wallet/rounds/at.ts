import type { Round } from '@stillmine/core/rounds/check'

/** A round's own page. */
export const roundAt = ({ coin, minutes, start }: Round) => `/round/${coin}/${minutes}/${start}`
