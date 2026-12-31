/** What each place to earn is called, who's behind it, and what it does with the money. */
import { t } from '@lingui/core/macro'
import type { WayId } from '@stillmine/core/earn/ways'

interface Named {
  /** Under its column. */
  short: string
  /** On its own page. */
  name: string
  by: string
  does: string
  /** Nobody else can change how it works alone, or somebody can. */
  who: string
  /** Inside a sentence: "a year at Blend". */
  at: string
}
const council = () => t`4 of 7 people, together`
const etherfuse = () => t`3 of 5 people, together`
const gamis = () => t`One key, Gami Labs`

export const namesOf = (id: WayId, network: 'mainnet' | 'testnet'): Named => {
  if (id === 'bills')
    return {
      ...{ short: t`US bills`, name: t`US treasury bills`, by: t`By Etherfuse` },
      ...{ does: t`The US government pays`, who: etherfuse(), at: t`at US treasury bills` },
    }
  if (id === 'brazil')
    return {
      ...{ short: t`Brazil’s bills`, name: t`Brazil’s treasury bills`, by: t`By Etherfuse` },
      ...{ does: t`In Brazilian reais`, who: etherfuse(), at: t`at Brazil’s treasury bills` },
    }
  if (id === 'mexico')
    return {
      ...{ short: t`Mexico’s bills`, name: t`Mexico’s treasury bills`, by: t`By Etherfuse` },
      ...{ does: t`In Mexican pesos`, who: etherfuse(), at: t`at Mexico’s treasury bills` },
    }
  if (id === 'gami' || id === 'gami-xlm')
    return {
      ...{ short: 'Gami', name: id === 'gami' ? 'Gami earnUSDC' : 'Gami earnXLM', by: t`Vault on Upshift` },
      does: id === 'gami' ? t`Puts your dollars in many places` : t`Puts your Lumens in many places`,
      ...{ who: gamis(), at: t`at ${'Gami'}` },
    }
  if (id === 'pot') {
    const at = network === 'testnet' ? 'Noether' : 'Zenex'
    return {
      ...{ short: at, name: t`The traders’ pot`, by: t`At ${at}` },
      ...{ does: t`You’re the other side of the traders`, who: t`One key, ${at}`, at: t`at ${at}` },
    }
  }
  return {
    ...{ short: 'Blend', name: id === 'blend-eur' ? t`Euro Coin, lent out` : 'Blend', by: t`Lending pool` },
    does:
      id === 'blend'
        ? t`Lends your dollars to others`
        : id === 'blend-eur'
          ? t`In euros, at ${'Blend'}`
          : t`Lends your Lumens to others`,
    ...{ who: council(), at: t`at ${'Blend'}` },
  }
}
