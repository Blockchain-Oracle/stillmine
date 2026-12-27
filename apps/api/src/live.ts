/** The live line. A wallet says which addresses it's showing, and hears what happens to them as it happens. */

import type { Coming } from '@stillmine/core/across/coming'
import { isAddress } from '@stillmine/core/address'
import type { NetworkId } from '@stillmine/core/config'
import { NETWORKS } from '@stillmine/core/config'
import type { Event } from '@stillmine/core/flow'

export type Message =
  | { type: 'action'; network: NetworkId; owner: string; id: string; report: Event }
  | { type: 'across'; network: NetworkId; owner: string; coming: Coming }
  | {
      type: 'received'
      network: NetworkId
      owner: string
      coin: string
      units: string
      from: string
      hash: string
      block: number
    }

interface Line {
  send(text: string): void
}
/** More addresses than any one wallet shows at once. */
const MOST = 12

const lines = new Map<Line, Set<string>>()
const others = new Set<(m: Message) => void>()
const watchers = new Map<string, Set<Line>>()
const name = (network: string, owner: string) => `${network} ${owner}`

export const live = {
  /** Replaces what this wallet was watching. */
  watch(line: Line, wanted: unknown): NetworkId[] {
    live.leave(line)
    const names = new Set<string>()
    const networks = new Set<NetworkId>()
    for (const w of Array.isArray(wanted) ? wanted.slice(0, MOST) : []) {
      const { network, address } = (w ?? {}) as { network?: NetworkId; address?: string }
      if (!network || !NETWORKS[network] || typeof address !== 'string' || !isAddress(address)) continue
      names.add(name(network, address))
      networks.add(network)
    }
    lines.set(line, names)
    for (const n of names) watchers.set(n, (watchers.get(n) ?? new Set()).add(line))
    return [...networks]
  },
  leave(line: Line) {
    for (const n of lines.get(line) ?? []) {
      const left = watchers.get(n)
      left?.delete(line)
      if (!left?.size) watchers.delete(n)
    }
    lines.delete(line)
  },
  tell(m: Message) {
    const text = JSON.stringify(m)
    for (const line of watchers.get(name(m.network, m.owner)) ?? []) line.send(text)
    for (const hear of others) hear(m)
  },
  /** Everything that's told, for whoever takes it further than an open wallet. */
  each: (hear: (m: Message) => void) => void others.add(hear),
  /** Every address someone is looking at right now. */
  watched: (network: NetworkId) =>
    [...watchers.keys()].filter((n) => n.startsWith(`${network} `)).map((n) => n.slice(network.length + 1)),
}
