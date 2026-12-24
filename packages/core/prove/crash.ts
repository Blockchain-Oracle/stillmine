/**
 * Kills our own server at the worst moments of a real payment. The wallet must still tell the truth, and nobody may
 * be paid twice. It starts a server of its own, with its own account. `pnpm prove:crash`
 */
import { type ChildProcess, spawn } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Keypair } from '@stellar/stellar-sdk'
import { judge, readAccount } from '../src/chain/index.ts'
import { type Action, begin as beginAction, engine } from '../src/flow/index.ts'
import { begin, finish } from '../src/make/index.ts'
import { approve, prepareSend } from '../src/send/index.ts'
import { liveLine, ourServer } from '../src/server/index.ts'
import { fund, log, must, ONE, Person, stellar } from './kit.ts'

const port = 8791
const api = join(import.meta.dirname, '../../../apps/api')
const env = {
  ...process.env,
  PORT: String(port),
  DATA: join(mkdtempSync(join(tmpdir(), 'stillmine-')), 'crash.db'),
  TESTNET_SECRET: Keypair.random().secret(),
}
const server = ourServer(`http://localhost:${port}`)
const pause = (ms: number) => new Promise((d) => setTimeout(d, ms))

let child: ChildProcess
async function up() {
  child = spawn(process.execPath, ['src/index.ts'], { cwd: api, env, stdio: 'ignore' })
  while (!(await server.ready().catch(() => ({ testnet: false }))).testnet) await pause(200)
}
/** No goodbye: what a power cut does. */
const kill = () => child.kill('SIGKILL')
process.on('exit', () => child?.kill('SIGKILL'))

const me = new Person()
const [shop] = await Promise.all([fund(), up()])
const making = begin(stellar, me, Date.now())
await finish({ stellar, server, keys: me, making })
log('K', 'wallet made', making.owner)
const to = shop.publicKey()
const held = async () => (await readAccount(stellar, to)).xlm
const before = await held()

const e = engine({
  server,
  judge: (_, proof, until) => judge(stellar, proof, until),
  store: { all: async () => [], save: async () => {} },
})
// The live line, as the wallet has it. Without it, the steps in between can pass unseen.
const line = liveLine(`http://localhost:${port}`, {
  message: (m) => m.type === 'action' && e.heard(m.id, m.report),
  open: () => {},
})
line.watch([{ network: 'testnet', address: making.owner }])
const now = (id: string) => e.list().find((a) => a.id === id) as Action

async function start(units: bigint) {
  const what = { kind: 'send', coin: { id: 'native', code: 'XLM' }, amount: units.toString(), to } as const
  const ready = await prepareSend(stellar, { ...making, what })
  const job = approve(stellar, ready, making.guard, me.signing, ready.block)
  await e.start(beginAction({ network: 'testnet', owner: making.owner, what, job }, Date.now()))
  return job.id
}
const ended = (a: Action) => a.state === 'done' || a.state === 'failed'
/** Stops with an error if the payment ended without ever being seen like this, or after four minutes. */
async function when(id: string, ok: (a: Action) => boolean) {
  const until = Date.now() + 240_000
  while (!ok(now(id))) {
    if (ended(now(id)) || Date.now() > until) throw new Error(`Never seen: ${JSON.stringify(now(id))}`)
    await pause(5)
  }
  return now(id)
}
const since = (a: Action) => `${((Date.now() - a.at) / 1000).toFixed(1)} s`

// 1. It reached Stellar, then our server died before writing down the result. It stays dead.
const first = await start(ONE / 2n)
await when(first, (a) => !!a.sent)
kill()
const one = await when(first, ended)
must('sent, with our server dead', one.state === 'done')
log(
  'K',
  `1. killed after sending: the wallet still said Sent, after ${since(one)}, from Stellar alone`,
  one.end?.hash,
)
await up()
const word = await server.ask('testnet', first)
must('our server finds out too', word?.type === 'happened' || word?.type === 'sent')

// 2. It was written down, but not sent. Our server comes back and carries on by itself.
const second = await start(ONE / 2n)
await when(second, (a) => a.state === 'waiting' && !a.sent)
kill()
await pause(1_500)
await up()
const two = await when(second, ended)
must('carried on after a restart', two.state === 'done')
log('K', `2. killed before sending, then restarted: paid after ${since(two)}`, two.end?.hash)

// 3. The same, but our server never comes back in time. "Failed" may only be said once the approval has ended.
const third = await start(ONE / 2n)
await when(third, (a) => a.state === 'waiting' && !a.sent)
kill()
const three = await when(third, ended)
must('failed', three.state === 'failed')
must('never before the approval ended', !!three.final)
log('K', `3. killed for good: said "failed" only after ${since(three)}, when the approval had ended`)
await up()
for (let i = 0; i < 20; i++) {
  if ((await server.ask('testnet', third))?.type === 'refused') break
  await pause(500)
}
must('our server gives up on it as well', (await server.ask('testnet', third))?.type === 'refused')
must('two payments arrived, not three', (await held()) - before === ONE)
log('K', 'exactly two payments of 0.5 XLM arrived. PASSED')
e.stop()
line.close()
kill()
process.exit(0)
