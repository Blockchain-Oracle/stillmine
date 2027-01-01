/**
 * The $500 bounty: an address with 500 USDC, and its secret key for everybody. The key is in our server's settings and
 * nowhere in the code, and nobody gets it, or even the address, before it opens. Not then either while it can still move
 * the money: Stellar has to say first that this key is off.
 */
import { Keypair } from '@stellar/stellar-sdk'

interface Bounty {
  opens: number
  address: string
  key: string
}
/** `{"opens":"2027-02-01T12:00:00Z","address":"G…","key":"S…"}`. One that's wrong stays closed, and we say so to ourselves. */
function bountyFrom(set: string | undefined): Bounty | undefined {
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
/** Before it opens, only when that is: the page counts down to it. `isOff` asks Stellar about the address's own key. */
export function bountyOf(set: string | undefined, isOff: (address: string) => Promise<boolean>) {
  const b = bountyFrom(set)
  // Once off it stays off, also after somebody took the money. What can't be read counts as on.
  let off = false
  let asking: Promise<void> | undefined
  const ask = async (address: string) => {
    off = await isOff(address).catch(() => false)
    asking = undefined
    if (!off) console.error('The bounty’s old key isn’t off, or Stellar can’t be read. It stays closed.')
  }
  return async (now: number) => {
    if (b && now >= b.opens && !off) {
      asking ??= ask(b.address)
      await asking
    }
    return b && now >= b.opens && off ? b : { is: 'soon' as const, ...(b && { opens: b.opens }) }
  }
}
