/** One network, with everything that serves it. */
import { connect, type Stellar } from '@stillmine/core/chain'
import { NETWORKS } from '@stillmine/core/config'
import { Across } from './across.ts'
import { Blocks } from './carry/blocks.ts'
import { Jobs, reportOf } from './carry/jobs.ts'
import { Ours } from './carry/ours.ts'
import { Pool } from './carry/pool.ts'
import { Changes } from './changes.ts'
import { Collected } from './collectibles.ts'
import { incoming } from './incoming.ts'
import { Keeper } from './keeper.ts'
import { live } from './live.ts'
import { log } from './log.ts'
import type { Messages } from './messages/index.ts'
import { heardTo } from './messages/store.ts'
import type { Settings } from './settings.ts'
import { jobs, wallets as known, tidy } from './store.ts'
import { TestMoney } from './test-money.ts'
import { Wallets } from './wallets.ts'

export interface Served {
  stellar: Stellar
  blocks: Blocks
  ours: Ours
  jobs: Jobs
  wallets: Wallets
  changes: Changes
  keeper: Keeper
  across: Across
  collected: Collected
  money?: TestMoney
  /** False while its accounts are still being opened. */
  ready: boolean
}

const HOUR = 3_600_000

export function serveNetwork(settings: Settings, messages: Messages): Served {
  const { network } = settings
  const stellar = connect(NETWORKS[network])
  const blocks = new Blocks(stellar)
  const pool = new Pool(stellar, settings.secret, settings.carriers)
  const ours = new Ours(stellar, pool, blocks, settings)
  const wallets = new Wallets(ours, settings)
  const collected = new Collected(stellar, wallets.guardOf)
  const carried = new Jobs({
    stellar,
    settings,
    pool,
    blocks,
    ours,
    guards: { of: wallets.guardOf, holds: wallets.holds, open: wallets.isOpen, coin: wallets.isCoin },
    tell: (r) => {
      live.tell({ type: 'action', network, owner: r.owner, id: r.id, report: reportOf(r) })
      if (r.state === 'happened' && r.kind === 'send' && !r.balances?.length) void collected.moved(r.owner)
    },
  })
  const served: Served = {
    ...{ stellar, blocks, ours },
    wallets,
    jobs: carried,
    changes: new Changes({ ours, wallets, settings }),
    keeper: new Keeper({ ours, wallets, settings }),
    across: new Across({ ours, wallets, settings }),
    collected,
    money: NETWORKS[network].friendbot ? new TestMoney(ours, settings) : undefined,
    ready: false,
  }
  let deaf = false
  blocks.each(
    () => live.watched(network).length > 0 || messages.owners(network).size > 0,
    async (from, to) => {
      try {
        const read = await incoming(stellar, network, from, to, messages.owners(network))
        heardTo.set(network, read)
        deaf = false
        return read
      } catch (e) {
        if (!deaf) log('payments-unheard', { network, why: String(e).slice(0, 200) })
        deaf = true
        throw e
      }
    },
    heardTo.of(network),
  )
  // Closed phones are waiting from the first moment, and none of them will say so.
  blocks.wake()

  messages.watch(network, stellar, (owner) => known.guardsOf(network, owner))
  tidy(network)
  setInterval(() => tidy(network), HOUR).unref()
  const left = jobs.running(network)
  const busy = new Set(
    left.flatMap((r) => (r.state === 'sent' && r.carrier !== undefined ? [r.carrier] : [])),
  )
  const start = async () => {
    await served.money?.stock()
    await pool.ready(busy)
    served.ready = true
    served.keeper.start()
    served.across.start()
    if (process.env.GATHER !== 'off') served.collected.start()
    log('ready', { network, carriers: settings.carriers, unfinished: left.length })
  }
  served.jobs.resume(left)
  void wallets.resume()
  served.changes.resume()
  const attempt = () =>
    start().catch((e) => {
      log('not-ready', { network, why: String(e?.message ?? e).slice(0, 200) })
      setTimeout(attempt, 15_000)
    })
  void attempt()
  return served
}
