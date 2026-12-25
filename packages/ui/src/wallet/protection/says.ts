/** Small wording the protection pages share. */

import { t } from '@lingui/core/macro'
import { day } from '@stillmine/core/say'
import type { Health } from '@stillmine/core/wallet'
import { STANDS } from '@stillmine/core/words'

export const on = (at: number) => day(at)

/** What's wrong with a wallet, with the day it matters. Nothing if all is well, or it has left. */
export function trouble(h: Health | undefined) {
  if (!h || h.stands === 'fine' || h.stands === 'left') return undefined
  const { title, fix } = STANDS[h.stands]
  return { title: h.stands === 'renews' && h.ends ? t`Sending stops ${on(h.ends)}` : title, fix }
}
/** What puts it right. Its ending says which of them it was. */
export const healing = (h: Health) =>
  ({
    kind: 'renew',
    ...((h.stands === 'open' || h.stands === 'loose') && { heals: h.stands }),
  }) as const
