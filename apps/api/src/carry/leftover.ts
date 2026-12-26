/**
 * Money at one-time addresses whose work is done. An exchange that sends some back sends it there, and Stellar opens
 * the address again for it. Nobody would ever look, so we do.
 */
import { type Stellar, stillOpen } from '@stillmine/core/chain'
import type { NetworkId } from '@stillmine/core/config'
import type { Leftover } from '@stillmine/core/read/home'
import { jobs, links } from '../store.ts'

const FRESH = 60_000
const MOST = 2_000
/** Stellar answers for two hundred at once. */
const MOST_ASKED = 200
const kept = new Map<string, { at: number; answer: Promise<Leftover[]> }>()

export function leftovers(stellar: Stellar, network: NetworkId, owner: string): Promise<Leftover[]> {
  const name = `${network} ${owner}`
  const had = kept.get(name)
  if (had && Date.now() - had.at < FRESH) return had.answer
  const used = [...jobs.helped(network, owner), ...links.helped(network, owner)].slice(0, MOST_ASKED)
  if (!used.length) return Promise.resolve([])
  const answer = stillOpen(
    stellar,
    used.map((r) => r.helper),
  ).then((open) =>
    used.flatMap(({ id, helper, coin }) => {
      const xlm = open.get(helper)
      return xlm === undefined ? [] : [{ helper, number: id, coin, xlm: xlm.toString() }]
    }),
  )
  kept.set(name, { at: Date.now(), answer })
  if (kept.size > MOST) kept.delete(kept.keys().next().value as string)
  answer.catch(() => kept.delete(name))
  return answer
}
