/**
 * Proves the wallet's own code through our own server, on Stellar's Testnet: a wallet is made, it's paid, it
 * pays, and Stellar alone can say what happened. `SERVER=http://localhost:8787 pnpm prove:server`
 */
import { Keypair } from '@stellar/stellar-sdk'
import { judge } from '../src/chain/index.ts'
import { type Action, begin as beginAction, engine, look } from '../src/flow/index.ts'
import { begin, finish, protectedNow } from '../src/make/index.ts'
import { approve, prepareSend } from '../src/send/index.ts'
import { goOn } from '../src/send/onward.ts'
import { liveLine, ourServer } from '../src/server/index.ts'
import { log, must, ONE, Person, stellar } from './kit.ts'

const base = process.env.SERVER ?? 'http://localhost:8787'
const server = ourServer(base)
const network = 'testnet'

const me = new Person()
const started = Date.now()
const making = begin(stellar, me, started)
await finish({ stellar, server, keys: me, making, step: once((s) => log('S', s)) })
must('protected on Stellar itself', await protectedNow(stellar, making.owner, making.guard))
log('S', `wallet made in ${((Date.now() - started) / 1000).toFixed(1)} s`, making.owner)

const kept = new Map<string, Action>()
const e = engine({
  server,
  judge: (_, proof, until) => judge(stellar, proof, until),
  goOn: (a) => goOn(stellar, a),
  store: {
    all: async () => [...kept.values()],
    save: async (a) => void kept.set(a.id, a),
  },
})
const line = liveLine(base, {
  message: (m) => {
    if (m.type === 'action') e.heard(m.id, m.report)
    else if (m.type === 'received') log('S', `live: received ${Number(m.units) / 1e7} ${m.coin}`, m.hash)
  },
})
line.watch([{ network, address: making.owner }])

const asked = Date.now()
const money = await server.testMoney(network, making.owner)
must('Testnet money', money.ok)
log('S', `Testnet money in ${((Date.now() - asked) / 1000).toFixed(1)} s`)

async function pay(to: string, units: bigint, opens = false) {
  const what = {
    kind: 'send',
    coin: { id: 'native', code: 'XLM' },
    amount: units.toString(),
    to,
    opens,
  } as const
  const t = Date.now()
  const ready = await prepareSend(stellar, { ...making, what })
  const reviewed = Date.now() - t
  const job = approve(stellar, ready, making.guard, me, ready.block)
  const at = Date.now()
  const seen: string[] = []
  const stop = e.watch(() => {
    const a = e.list().find((x) => x.id === job.id)
    const now = a && look(a, Date.now())
    if (now && seen.at(-1)?.split(' ')[0] !== now)
      seen.push(`${now} ${((Date.now() - at) / 1000).toFixed(1)}s`)
  })
  await e.start(beginAction({ network, owner: making.owner, what, job }, at))
  for (;;) {
    const a = e.list().find((x) => x.id === job.id) as Action
    if (a.state === 'done' || a.state === 'failed') {
      stop()
      log(
        'S',
        `${units / ONE} XLM: review ${reviewed} ms, then ${seen.join(', ')}`,
        a.end?.hash ?? a.no?.code,
      )
      return { a, job }
    }
    await new Promise((d) => setTimeout(d, 100))
  }
}

const friend = Keypair.random().publicKey()
const first = await pay(friend, 5n * ONE, true)
must('first payment landed and opened the address', first.a.state === 'done')
const second = await pay(friend, 3n * ONE)
must('second payment landed', second.a.state === 'done')
const twice = await server.hand(second.job)
must('handing the same one over again pays nothing more', twice.type === 'happened')

const all = await Promise.all(Array.from({ length: 5 }, (_, i) => pay(friend, BigInt(i + 1) * ONE)))
must(
  'five at once all landed',
  all.every((x) => x.a.state === 'done'),
)

const home = await server.home(network, making.owner, all.at(-1)?.a.end?.block)
log(
  'S',
  `home: ${home.coins.map((c) => `${c.amount} ${c.code}`).join(', ')}; ${home.history?.rows.length} rows; old key ${home.oldKey}`,
)
for (const r of home.history?.rows ?? []) log('S', `  ${r.kind} ${r.amount ?? ''} ${r.coin?.code ?? ''}`)
line.close()
e.stop()
log('S', 'PASSED')

function once<T>(f: (x: T) => void) {
  let last: T | undefined
  return (x: T) => {
    if (x !== last) f(x)
    last = x
  }
}
