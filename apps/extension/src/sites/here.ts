/** What the wallets of this browser have signed for sites: it stands with everything else they keep. */
import { browserKeep } from '@stillmine/ui/keep'
import type { Signed } from './kept.ts'

export const signed: Signed = async () => {
  try {
    return Object.values((await browserKeep.read())?.given ?? {}).flat()
  } catch {
    return undefined
  }
}
