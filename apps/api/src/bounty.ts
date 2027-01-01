/**
 * The $500 bounty: an address with 500 USDC, and its secret key for everybody. The key is in our server's settings and
 * nowhere in the code, and nobody gets it, or even the address, before it opens.
 */
import { Keypair } from '@stellar/stellar-sdk'

export interface Bounty {
  opens: number
  address: string
  key: string
}
/** `{"opens":"2027-02-01T12:00:00Z","address":"G…","key":"S…"}`. One that's wrong stays closed, and we say so to ourselves. */
export function bountyFrom(set: string | undefined): Bounty | undefined {
  if (!set) return
  try {
    const { opens, address, key } = JSON.parse(set) as Record<keyof Bounty, string>
    const at = Date.parse(opens)
    if (at && Keypair.fromSecret(key).publicKey() === address) return { opens: at, address, key }
  } catch {
    // Not what went wrong: that could have the key in it.
  }
  console.error('BOUNTY can’t be read, or its key isn’t the address’s own. It stays closed.')
}
/** Before it opens, only when that is: the page counts down to it. */
export const shown = (b: Bounty | undefined, now: number) =>
  b && now >= b.opens ? b : { is: 'soon' as const, ...(b && { opens: b.opens }) }
