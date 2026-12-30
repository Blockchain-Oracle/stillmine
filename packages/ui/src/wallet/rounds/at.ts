import { ROUND_LINK, type Round, roundName } from '@stillmine/core/rounds/check'

/** A round's own page. */
export const roundAt = ({ coin, minutes, start }: Round) => `/round/${coin}/${minutes}/${start}`
/** The link that's handed on. It opens the same page, also for somebody without a wallet. */
export const linkOf = (r: Round) => `${ROUND_LINK}${roundName(r)}`
