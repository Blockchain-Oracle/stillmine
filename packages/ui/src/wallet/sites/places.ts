/** Sites on Stellar that show WalletConnect when somebody connects there, so this wallet works on them. Each was opened to see it. */
import { t } from '@lingui/core/macro'
import type { NetworkId } from '@stillmine/core/config'
import type { SiteWho } from '@stillmine/core/server'
import aquarius from '../../logos/aqua.svg'
import blend from '../../logos/blend.png'
import defindex from '../../logos/sites/defindex.png'
import lab from '../../logos/sites/lab.png'
import soroswap from '../../logos/sites/soroswap.png'
import stellarx from '../../logos/sites/stellarx.png'

export interface Place {
  id: string
  name: string
  host: string
  logo: string
  does: () => string
}
const lends = () => t`Lend and borrow`
const swaps = () => t`Swap coins`

const PLACES: Record<NetworkId, Place[]> = {
  testnet: [
    { id: 'blend', name: 'Blend', host: 'testnet.blend.capital', logo: blend, does: lends },
    { id: 'aquarius', name: 'Aquarius', host: 'testnet.aqua.network', logo: aquarius, does: swaps },
    { id: 'lab', name: 'Stellar Lab', host: 'lab.stellar.org', logo: lab, does: () => t`Try anything out` },
  ],
  mainnet: [
    { id: 'blend', name: 'Blend', host: 'mainnet.blend.capital', logo: blend, does: lends },
    { id: 'aquarius', name: 'Aquarius', host: 'aqua.network', logo: aquarius, does: swaps },
    { id: 'stellarx', name: 'StellarX', host: 'www.stellarx.com', logo: stellarx, does: () => t`Trade` },
    { id: 'soroswap', name: 'Soroswap', host: 'app.soroswap.finance', logo: soroswap, does: swaps },
    { id: 'defindex', name: 'DeFindex', host: 'app.defindex.io', logo: defindex, does: () => t`Earn` },
  ],
}
/** `but`: the ones they're connected to already. */
export const placesOn = (network: NetworkId, but: (SiteWho | undefined)[] = []) =>
  PLACES[network].filter((p) => !but.some((w) => w && [w.real, w.says].includes(p.host)))
export const placeOf = (network: NetworkId, id: unknown) => PLACES[network].find((p) => p.id === id)
/** As every site's logo is drawn. */
export const whoOf = (p: Place): SiteWho => ({ name: p.name, says: p.host, logo: p.logo })
