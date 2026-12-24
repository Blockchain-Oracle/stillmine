/** Small wording the protection pages share. */
import type { Health } from '@stillmine/core/wallet'
import { STANDS } from '@stillmine/core/words'

export const on = (at: number) =>
  new Date(at).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    ...(new Date(at).getFullYear() !== new Date().getFullYear() && { year: 'numeric' }),
  })
export const many = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

/** What's wrong with a wallet, with the day it matters. Nothing if all is well, or it has left. */
export function trouble(h: Health | undefined) {
  if (!h || h.stands === 'fine' || h.stands === 'left') return undefined
  const { title, fix } = STANDS[h.stands]
  return { title: h.stands === 'renews' && h.ends ? `Sending stops ${on(h.ends)}` : title, fix }
}
/** What puts it right. Its ending says which of them it was. */
export const healing = (h: Health) =>
  ({
    kind: 'renew',
    ...((h.stands === 'open' || h.stands === 'loose') && { heals: h.stands }),
  }) as const
