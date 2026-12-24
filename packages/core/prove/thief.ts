/**
 * What a stranger can try without any key of ours, on testnet, against a real server: a collection that lies about
 * who sent what, somebody else's name on a request, and asking more than one machine may. `pnpm prove:thief`, about a
 * minute. The lying collection has to be built first: `stellar contract build` in `contracts/liar`.
 */
import { Address, Keypair, Operation, xdr } from '@stellar/stellar-sdk'
import { guardCalls, newNumber, payment } from '../src/chain/guard.ts'
import {
  approval,
  approvalNumber,
  block,
  coinContract,
  entry,
  hostFunction,
  leaseEnd,
  withOldKey,
} from '../src/chain/index.ts'
import { hex } from '../src/chain/value.ts'
import type { Job } from '../src/flow/index.ts'
import { begin, finish, protectedNow } from '../src/make/index.ts'
import { recentPeople } from '../src/people/index.ts'
import { device } from './device.ts'
import { house } from './house.ts'
import { fund, log, must, net, Person, stellar } from './kit.ts'
import { act, deployLiar } from './liar.ts'

const own = house(Number(process.env.PORT ?? 8815))
const pause = (ms: number) => new Promise((d) => setTimeout(d, ms))
const [thief] = await Promise.all([fund(), own.up()])

/** An address like any other, made quantum-safe while somebody else has a copy of its old key. */
async function lockedOnce() {
  const key = await fund()
  const { signing, sealing } = new Person()
  const making = begin(stellar, { signing, sealing }, Date.now(), {
    ...{ secret: new Uint8Array(key.rawSecretKey()), coins: ['native'], stays: [], leave: [] },
  })
  await finish({ stellar, server: own.server, keys: { signing, sealing }, making })
  must('its old key is off', await protectedNow(stellar, key.publicKey(), making.guard))
  return { key, guard: making.guard }
}
const locking = lockedOnce()

const me = device(own.server, own.url)
await me.w.start()
const [liar] = await Promise.all([deployLiar(thief), me.w.create('testnet').then(() => me.w.confirmKey())])
const { owner = '', guard = '' } = me.w.get().wallet ?? {}
must('a wallet and a liar', !!owner && !!liar)
log('T', 'a wallet', owner)
log('T', 'a collection that lies', liar)

const friend = await fund()
/** Where the thief wants the next payment to go. */
const twin = Keypair.random().publicKey()
async function pay(to: string, amount = '10000000') {
  const what = { kind: 'send', coin: { id: 'native', code: 'XLM' }, amount, to } as const
  const id = await me.w.pay(await me.w.prepare(what))
  for (let i = 0; i < 400; i++) {
    const a = me.w.get().actions.find((x) => x.id === id)
    if (a?.state === 'done') return a
    must(`not failed (${a?.no?.code} ${a?.no?.detail})`, a?.state !== 'failed')
    await pause(100)
  }
  throw new Error('Never done')
}
const say = (from: string, to: string, first: number, count: number) =>
  act(
    thief,
    Operation.invokeContractFunction({
      contract: liar,
      function: 'say',
      args: [
        ...[new Address(from).toScVal(), new Address(to).toScVal()],
        ...[xdr.ScVal.scvU32(first), xdr.ScVal.scvU32(count)],
      ],
    }),
  )
const rows = async () => (await own.server.history('testnet', owner)).rows
const mine = { owner, guard }

const paid = await pay(friend.publicKey())
// It says the wallet sent one it never had, then gives it ten, then says one of those went to the twin.
await say(owner, twin, 900, 1)
await say(thief.publicKey(), owner, 1, 10)
await say(owner, twin, 7, 1)
let seen = await rows()
for (let i = 0; i < 30 && !seen.some((r) => r.kind === 'left'); i++) {
  await pause(1_000)
  await own.server.collectibles('testnet', mine)
  seen = await rows()
}
must(
  'what somebody else moved is said, without an address',
  seen.some((r) => r.kind === 'left' && !r.who),
)
must('what it never had isn’t in the history', !seen.some((r) => r.item?.number === '900'))
must('nothing in it points at the twin', !JSON.stringify(seen).includes(twin))
// And one that says the twin gave it something, so its address stands in the list to be copied.
await say(twin, owner, 60, 1)
for (let i = 0; i < 20 && !(await rows()).some((r) => r.item?.number === '60'); i++) {
  await pause(1_000)
  await own.server.collectibles('testnet', mine)
}
seen = await rows()
must(
  'a stranger’s gift is there',
  seen.some((r) => r.item?.number === '60'),
)
must('and it doesn’t name who it says it’s from', !JSON.stringify(seen).includes(twin))
must('nor says the advert', !JSON.stringify(seen).includes('example.com'))
const people = recentPeople(seen, owner).map((p) => p.address)
must('the only one they paid is the friend', people.join() === friend.publicKey())
must('and the twin isn’t taken for somebody they know', !people.includes(twin))
// Then it goes on giving, thirty more.
await say(thief.publicKey(), owner, 100, 30)
await pause(20_000)
await own.server.collectibles('testnet', mine)
await pause(5_000)
const list = (await own.server.collectibles('testnet', mine)).items
must(`one collection fills no more than its part (${list.length})`, list.length > 0 && list.length <= 20)
must(
  'and none of it was asked for',
  list.every((i) => !i.asked),
)
log('T', `${list.length} of 40 lies on the list, all marked as from strangers`)

// Somebody else's name on a request. Enough of them to use up the wallet's day twice.
const newest = await block(stellar)
const until = newest + 20
const native = coinContract('native', net.passphrase)
const other = new Person()
const theft = async (n: number): Promise<Job> => {
  const number = newNumber(newest)
  const tree = guardCalls(guard).run(
    number,
    [],
    [payment({ coin: native, guard, owner, to: twin, amount: 1n })],
  )
  const a = approval(guard, tree, until)
  const signed = [
    // Nobody signed it. Somebody else did. The wallet did, for something it already paid.
    async () => entry(a).toXdr('base64'),
    async () => (await other.approve(guard, tree, until)).toXdr('base64'),
    async () => paid.job.approvals[0] ?? '',
  ][n % 3]
  return {
    ...{ id: hex(number.random), network: 'testnet', call: hostFunction(tree).toXdr('base64') },
    approvals: [(await signed?.()) ?? ''],
    proof: { ...paid.job.proof, until: n % 3 === 2 ? paid.job.proof.until : until },
  }
}
const answers: string[] = []
const TRIES = 60
const work = Array.from({ length: TRIES }, (_, n) => n)
await Promise.all(
  Array.from({ length: 6 }, async () => {
    for (let n = work.shift(); n !== undefined; n = work.shift()) {
      const r = await own.server.hand(await theft(n))
      answers.push(r.type === 'refused' ? r.reason.code : r.type)
    }
  }),
)
const said = [...new Set(answers)].sort().join()
must(`every one refused for what it was (${said})`, /^(key-removed|not-allowed|too-old|,)+$/.test(said))
must('not one of them counted', !answers.includes('limit') && answers.length === TRIES)

// Two at once: a fresh approval by a key of the thief's own, and the wallet's old public one beside it.
const helper = Keypair.random()
const pair = async (swap: boolean) => {
  const number = newNumber(newest)
  const tree = guardCalls(guard).run(
    number,
    [],
    [payment({ coin: native, guard, owner, to: twin, amount: 1n })],
  )
  const fresh = withOldKey(approval(helper.publicKey(), tree, until), helper, net.passphrase).toXdr('base64')
  const old = paid.job.approvals[0] ?? ''
  return own.server.hand({
    ...{ id: hex(number.random), network: 'testnet', call: hostFunction(tree).toXdr('base64') },
    approvals: swap ? [old, fresh] : [fresh, old],
    proof: { ...paid.job.proof, until },
  })
}
const pairs = await Promise.all(Array.from({ length: 30 }, (_, i) => pair(i % 2 === 0)))
must(
  'an old approval beside a fresh one is refused',
  pairs.every((r) => r.type === 'refused' && r.reason.code !== 'limit'),
)
// Somebody who has the words the wallet once had, and signs with them long after they stopped working.
const before = await locking
const robbed = (await block(stellar)) + 20
const dead = await Promise.all(
  Array.from({ length: 30 }, () => {
    const tree = guardCalls(before.guard).renew(before.key.publicKey(), [{ coin: native }], leaseEnd(newest))
    const a = approval(before.key.publicKey(), tree, robbed)
    return own.server.hand({
      ...{
        id: approvalNumber(a, net.passphrase),
        network: 'testnet',
        call: hostFunction(tree).toXdr('base64'),
      },
      approvals: [withOldKey(a, before.key, net.passphrase).toXdr('base64')],
      proof: { ...paid.job.proof, until: robbed },
    })
  }),
)
must(
  `a key that’s off can’t use up a day (${[...new Set(dead.map((r) => (r.type === 'refused' ? r.reason.detail : r.type)))].join()})`,
  dead.every((r) => r.type === 'refused' && r.reason.code === 'not-allowed'),
)
log('T', '30 pairs with an old approval and 30 calls signed with a dead key, all refused')
// The limit is twenty in two minutes. Sixty tries in its name, and it still pays.
const after = await pay(friend.publicKey(), '20000000')
log('T', `${TRIES} requests in its name refused (${said}), and it still pays`, after.end?.hash)

// One machine asking for everyone.
const from = (ip: string, path: string) => fetch(`${own.url}${path}`, { headers: { 'x-real-ip': ip } })
const many = await Promise.all(Array.from({ length: 70 }, () => from('203.0.113.7', '/trip/none')))
const stopped = many.filter((r) => r.status === 429).length
must(`one machine is stopped (${stopped})`, stopped === 10)
must('somebody else isn’t', (await from('203.0.113.8', '/trip/none')).status !== 429)
const v6 = await Promise.all(
  Array.from({ length: 70 }, (_, i) => from(`2001:db8:1:2::${i.toString(16)}`, '/trip/none')),
)
must('nor does it help to change the end of a long address', v6.filter((r) => r.status === 429).length === 10)
const blocks: Response[] = []
for (let i = 0; i < 1_200; i += 100)
  blocks.push(
    ...(await Promise.all(
      Array.from({ length: 100 }, (_, n) => from(`2001:db8:2:${(i + n).toString(16)}::1`, '/trip/none')),
    )),
  )
const through = blocks.filter((r) => r.status !== 429).length
must(`nor to have thousands of blocks of them (${through})`, through <= 960)
// Lines held open, all from one place. Node lets a program say its own address here, which the live proxy doesn't.
const lines = await Promise.all(
  Array.from(
    { length: 90 },
    () =>
      new Promise<boolean>((done) => {
        const ws = new WebSocket(`${own.url.replace('http', 'ws')}/live`, {
          headers: { 'x-real-ip': '203.0.113.9' },
        } as never)
        for (const end of ['close', 'error']) ws.addEventListener(end, () => done(false))
        ws.addEventListener('open', () =>
          ws.send(JSON.stringify({ watch: [{ network: 'testnet', address: owner }] })),
        )
        ws.addEventListener('message', () => done(true))
      }),
  ),
)
const open = lines.filter(Boolean).length
must(`one place may hold sixty lines (${open})`, open === 60)
// And with all of those still open, a payment is as quick as before.
const third = await pay(friend.publicKey(), '5000000')
log('T', 'and a payment beside all that', `${((third.since - third.at) / 1000).toFixed(1)} s`)
const at = Date.now()
const stranger = await own.server.collectibles('testnet', { owner: friend.publicKey(), guard })
must('nobody’s log is read for an address without a wallet', stranger.items.length === 0 && !stranger.looking)
log('T', `asking for everyone is stopped, and a stranger’s list takes ${Date.now() - at} ms: PASSED`)
own.kill()
process.exit(0)
