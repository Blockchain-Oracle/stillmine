/**
 * What this browser saw leave another network. Our server follows all of it. This is for the day it has lost what it
 * knew: then it hears it again, because dollars that left there can only come here once somebody hands them over.
 */
import type { Announced } from '@stillmine/core/across/coming'
import type { NetworkId } from '@stillmine/core/config'
import type { OurServer } from '@stillmine/core/server'

const NAME = 'stillmine-coming'
const MOST = 20
export type Kept = Announced & { network: NetworkId; hash: string }

export function kept(): Kept[] {
  try {
    const all: unknown = JSON.parse(localStorage.getItem(NAME) ?? '[]')
    return Array.isArray(all) ? (all as Kept[]) : []
  } catch {
    return []
  }
}
const write = (all: Kept[]) => {
  try {
    if (all.length) localStorage.setItem(NAME, JSON.stringify(all.slice(-MOST)))
    else localStorage.removeItem(NAME)
  } catch {
    // Our server knows it too.
  }
}
export const keep = (one: Kept) => write([...kept().filter((k) => k.id !== one.id), one])
/** It's here, or it never left. */
export const drop = (id: string) => {
  const all = kept()
  if (all.some((k) => k.id === id)) write(all.filter((k) => k.id !== id))
}
/** Whatever our server has lost, it hears again. It says itself when one is over. */
export async function remind(server: OurServer) {
  for (const { network, ...said } of kept()) {
    try {
      const is = await server.comingAt(network, said.id)
      if (!is) await server.announce(network, said)
      else if (is.state === 'here' || is.state === 'gone') drop(said.id)
    } catch {
      // The next time they open the wallet.
    }
  }
}
