import { Asset } from '@stellar/stellar-sdk'

/** "native", or "CODE:ISSUER", as Stellar's library wants it. */
export function asset(id: string): Asset {
  if (id === 'native') return Asset.native()
  const [code = '', issuer] = id.split(':')
  return new Asset(code, issuer)
}

/** Every coin also has a contract, at an address anyone can work out. */
export const coinContract = (id: string, passphrase: string) => asset(id).contractId(passphrase)
