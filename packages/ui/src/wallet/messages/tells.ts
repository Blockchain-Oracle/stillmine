/** Tells our server what this device wants to hear about while it's closed. A phone and a browser do it the same way. */
import { language } from '@stillmine/core/say'
import type { Around, PhoneTells } from '../bindings.tsx'

export function tellsWith(
  it: Omit<PhoneTells, 'tell'>,
  { wallet, server }: Pick<Around, 'wallet' | 'server'>,
): PhoneTells {
  const now = async () => {
    try {
      // One that keeps us quiet has nothing to hear, so our server needn't know what it would have been.
      const may = (await it.allowed()) === 'yes'
      const about = may ? await wallet.hears() : { addresses: [], sites: [] }
      const nothing = !about.addresses.length && !about.sites.length
      const token = await it.token(nothing)
      if (!token) return nothing
      return await server.tellPhone({ ...about, kind: it.kind, token, language: language() })
    } catch {
      return false
    }
  }
  /** One after the other, so the last thing they chose is also the last thing our server hears. */
  let last = Promise.resolve(true)
  const tell = () => {
    last = last.then(now)
    return last
  }
  return { ...it, tell }
}
