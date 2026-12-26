/** Where what's known about dollars on their way here is kept, for every page that asks. */
import type { Coming } from '@stillmine/core/across/coming'

export const comingKey = (network: string, owner: string) => [network, owner, 'coming']
export const comingAtKey = (network: string, id: string) => [network, 'coming-at', id]
/** The same list with one of them as it stands now. */
export const withComing = (list: Coming[] | undefined, c: Coming): Coming[] => [
  ...(list ?? []).filter((x) => x.id !== c.id),
  c,
]
