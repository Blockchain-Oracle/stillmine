/** Where the wallet is. It has an address of its own. On somebody's own computer, where there's only one, it's at /app. */
import { WALLET, WEB } from '@stillmine/core/config/links'

const here = location.origin
export const isWallet = here === WALLET
/** What stands before every page of the wallet on this address. */
export const base = isWallet ? '' : '/app'
/** Where a button that opens the wallet leads. */
export const wallet = here === new URL(WEB).origin ? WALLET : base || '/'
/** Whether that's another address than this one. */
export const isElsewhere = wallet === WALLET
/** Whether what this browser kept at the old address is here. Most visits need nothing else of it. See `brought.ts`. */
export const isBrought = () => {
  try {
    return localStorage.getItem('stillmine-brought') === 'done'
  } catch {
    return true
  }
}
