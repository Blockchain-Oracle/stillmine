/**
 * The $500 bounty: an address with 500 USDC, and its secret key for everybody. The key is in our server's settings and
 * nowhere in the code, and nobody gets it, or even the address, before it opens. Not then either while anything but the
 * new key could move the money: Stellar has to show the whole lock first.
 */
import { Keypair } from '@stellar/stellar-sdk'

interface Bounty {
  opens: number
  address: string
  /** Its guard, the contract that checks the new key. */
  guard: string
  key: string
}
/** `{"opens":"2027-02-01T12:00:00Z","address":"G…","guard":"C…","key":"S…"}`. One that's wrong stays closed, and we say so to ourselves. */
function bountyFrom(set: string | undefined): Bounty | undefined {
  if (!set) return
  try {
    const { opens, address, guard, key } = JSON.parse(set) as Record<keyof Bounty, string>
    const at = Date.parse(opens)
    if (at && guard && Keypair.fromSecret(key).publicKey() === address)
      return { opens: at, address, guard, key }
  } catch {
    // Not what went wrong: that could have the key in it.
  }
  console.error('BOUNTY can’t be read, or its key isn’t the address’s own. It stays closed.')
}
/** How often we ask Stellar again while it isn't locked, however many people look. */
const AGAIN = 5000
/**
 * Before it opens, only when that is: the page counts down to it. `isLocked` reads on Stellar that the address's own key
 * is off, that nobody else may sign for it, and that the guard is its own.
 */
export function bountyOf(
  set: string | undefined,
  isLocked: (address: string, guard: string) => Promise<boolean>,
) {
  const b = bountyFrom(set)
  // Once seen, it's remembered: after somebody took the money the key still shows. What can't be read counts as open.
  let locked = false
  let asked = -AGAIN
  let asking: Promise<void> | undefined
  const ask = async ({ address, guard }: Bounty) => {
    locked = await isLocked(address, guard).catch(() => false)
    asking = undefined
    if (!locked)
      console.error('The bounty’s wallet isn’t locked, or Stellar can’t be read. Its key stays here.')
  }
  return async (now: number) => {
    if (b && now >= b.opens && !locked) {
      if (!asking && now - asked >= AGAIN) {
        asked = now
        asking = ask(b)
      }
      await asking
    }
    if (!b || now < b.opens || !locked) return { is: 'soon' as const, ...(b && { opens: b.opens }) }
    return { opens: b.opens, address: b.address, key: b.key }
  }
}
