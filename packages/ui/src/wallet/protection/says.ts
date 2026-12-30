/** Small wording the protection pages share. */

import { t } from '@lingui/core/macro'
import { day } from '@stillmine/core/say'
import type { ChangeNow, Health } from '@stillmine/core/wallet'
import { changeStopped, STANDS } from '@stillmine/core/words'
import { codeOf } from '../pieces.tsx'

export const on = (at: number) => day(at)

/** The coin a change is about: one that's being added, or taken off again. */
export const coinIn = (want: ChangeNow['want'] | undefined) =>
  want?.kind === 'coin' || want?.kind === 'drop' ? want.coin : undefined

/** It's about one coin, or one collection, and not about the wallet: nothing was left halfway, and this device still opens it. */
export const onlyA = (kind: 'coin' | 'collection', { want, stopped }: ChangeNow) =>
  (kind === 'coin' ? !!coinIn(want) : want.kind === kind) &&
  !stopped?.open &&
  !(stopped && changeStopped(stopped).over)

/** What's wrong with a wallet, with the day it matters. Nothing if all is well, or it has left. */
/** `stuck`: this device opened it, and closing it hasn't worked. */
export function trouble(h: Health | undefined, stuck?: boolean) {
  if (!h || h.stands === 'fine' || h.stands === 'left') return undefined
  // Another device of theirs opened it. It closes by itself, and this one can close it sooner.
  if (h.visit)
    return {
      title: t`Open for other sites`,
      fix: stuck ? t`It’s still open. Try again.` : t`Another device did this. Close it now`,
    }
  // Another site put a coin here. The rest can be sent as always.
  const [coin, ...more] = h.added ?? []
  if (coin)
    return more.length
      ? { title: t`Some coins can’t be sent yet`, fix: t`Get them ready` }
      : { title: t`${codeOf(coin)} can’t be sent yet`, fix: t`Get it ready` }
  const { title, fix } = STANDS[h.stands]
  return { title: h.stands === 'renews' && h.ends ? t`Sending stops ${on(h.ends)}` : title, fix }
}
/** What puts it right. Its ending says which of them it was. */
export const healing = (h: Health) =>
  ({
    kind: 'renew',
    ...((h.stands === 'open' || h.stands === 'loose') && { heals: h.stands }),
    ...(h.added && { heals: 'coins' as const }),
  }) as const
