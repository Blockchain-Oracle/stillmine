/** What a site asks for, in words. */
import { t } from '@lingui/core/macro'
import type { Reason } from '@stillmine/core/flow'
import { fromUnits, showAmount } from '@stillmine/core/money'
import { locale, ltr } from '@stillmine/core/say'
import type { Asked, Moves, SiteNo } from '@stillmine/core/sites'
import { changeStopped, short } from '@stillmine/core/words'
import { useHome, useMaker } from '../bindings.tsx'
import { codeOf, exact } from '../pieces.tsx'

export interface Said {
  text: string
  /** Missing for one thing of a collection, and for a coin we know nothing about. */
  amount?: string
  code?: string
  /** Who made it. Nothing for Stellar's own. */
  by?: string
  usd?: number
}
/** Not one of Stellar's own, but a contract somebody wrote. */
export const isContract = (coin: string) => coin.startsWith('C') && !coin.includes(':')

/** Behind an amount, a coin called "000 USDC" would turn 5 into 5 000. */
const apart = (code: string) => (/^\p{L}/u.test(code) ? code : `“${code}”`)

/** One movement in words. A coin anyone can make always says who made it. */
export function useSays(coins: Asked['coins']) {
  const maker = useMaker()
  const { data: home } = useHome()
  return (m: Moves): Said => {
    const by = short(m.coin)
    if (m.item !== undefined) return { text: m.item ? t`Collectible #${m.item}` : t`A collectible`, by }
    if (isContract(m.coin)) {
      const its = coins[m.coin]
      if (!its) return { text: t`A coin we don’t know`, by }
      const amount = its.places ? fromUnits(m.units, its.places) : `${m.units}`
      const shown = showAmount(amount, locale())
      const code = apart(its.code)
      return { text: ltr(`${shown}\u00a0${code}`), amount: shown, code, by }
    }
    const code = apart(codeOf(m.coin))
    const amount = exact(m.units)
    const price = home?.prices[m.coin]?.usd
    return {
      ...{ text: ltr(`${amount}\u00a0${code}`), amount, code },
      ...(m.coin !== 'native' && { by: maker({ id: m.coin, issuer: m.coin.split(':')[1] ?? '' }) }),
      ...(price !== undefined && { usd: Number(fromUnits(m.units)) * price }),
    }
  }
}

/** Why it's never signed. There's nothing to press that would sign it all the same. */
export const refusal = (why: SiteNo, site: string): [title: string, text: string] =>
  ({
    unreadable: [t`We can’t tell what this would do`, t`So we don’t sign it. Nothing left your wallet.`] as [
      string,
      string,
    ],
    protection: [
      t`This would change who controls your wallet`,
      t`We never sign that. Be careful with ${site}.`,
    ] as [string, string],
    keeps: [
      t`It wants to go on taking your money`,
      t`It asks for a permission that stays after you close this. We never give one.`,
    ] as [string, string],
    'not-yours': [
      t`This isn’t about your address`,
      t`Check on the site which address you’re using there.`,
    ] as [string, string],
    'too-dear': [t`It asks for far too high a fee`, t`Stellar costs almost nothing. We don’t sign this.`] as [
      string,
      string,
    ],
    fails: [
      t`This wouldn’t work right now`,
      t`Stellar tried it and refused. A price may have moved, or there’s too little of something.`,
    ] as [string, string],
    again: [t`It’s too old to sign`, t`Ask ${site} for it again.`] as [string, string],
  })[why]

/** Why a yes came to nothing before the site had anything. Whatever was opened for it closes by itself. */
export function stopped(why: Reason): { title: string; text: string } {
  if (why.detail === 'no-server')
    return {
      title: t`Our server can’t open it now`,
      text: t`It has to close your address again, so we stopped. Nothing was signed.`,
    }
  if (why.code === 'too-little' || why.code === 'key-removed' || why.detail === 'other-window')
    return changeStopped(why)
  return { title: t`It didn’t go through`, text: t`Stellar didn’t answer in time. Nothing was signed.` }
}
