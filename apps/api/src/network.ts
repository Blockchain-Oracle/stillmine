/** One network, with everything that serves it. */
import { connect, type Stellar } from '@stillmine/core/chain'
import { NETWORKS } from '@stillmine/core/config'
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
import type { Settings } from './settings.ts'
import { jobs, tidy } from './store.ts'
import { TestMoney } from './test-money.ts'
import { Wallets } from './wallets.ts'

export interface Served {
  stellar: Stellar
  blocks: Blocks
  jobs: Jobs
  wallets: Wallets
  changes: Changes
  keeper: Keeper
  collected: Collected
  money?: TestMoney
  /** False while its accounts are still being opened. */
  ready: boolean
}

const HOUR = 3_600_000
/** Only where test money exists. A missed turn is made up for an hour later. */
function keepRobMe(money: TestMoney) {
  const look = () => void money.keepRobMe().catch(() => undefined)
  look()
  setInterval(look, HOUR)
}

export function serveNetwork(settings: Settings): Served {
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
    stellar,
    blocks,
    wallets,
    jobs: carried,
    changes: new Changes({ ours, wallets, settings }),
    keeper: new Keeper({ ours, wallets, settings }),
    collected,
    money: NETWORKS[network].friendbot ? new TestMoney(ours) : undefined,
    ready: false,
  }
  blocks.each(
    () => live.watched(network).length > 0,
    (from, to) => incoming(stellar, network, from, to).catch(() => undefined),
  )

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
    if (process.env.GATHER !== 'off') served.collected.start()
    if (served.money) keepRobMe(served.money)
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
