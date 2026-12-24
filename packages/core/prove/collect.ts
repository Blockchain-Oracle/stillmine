/**
 * Collectibles on testnet, the whole way: one is made for the wallet, seen, sent, and seen leaving. `pnpm
 * prove:collect`, about a minute and a half.
 */
import { Account, Address, Keypair, Operation, TransactionBuilder } from '@stellar/stellar-sdk'
import { mayGive, ownerOf, readAccount, send } from '../src/chain/index.ts'
import { STONES } from '../src/config/index.ts'
import type { Action, Item } from '../src/flow/index.ts'
import { readHistory } from '../src/read/home.ts'
import { WouldFail } from '../src/wallet/index.ts'
import { device } from './device.ts'
import { house } from './house.ts'
import { fund, log, must, net, stellar } from './kit.ts'

const own = house(Number(process.env.PORT ?? 8811))
await own.up()
const pause = (ms: number) => new Promise((d) => setTimeout(d, ms))
const stones = STONES.testnet ?? ''
const maker = await fund()

async function mint(to: string) {
  const { sequence } = await readAccount(stellar, maker.publicKey())
  const t = new TransactionBuilder(new Account(maker.publicKey(), sequence.toString()), {
    fee: '1000000',
    networkPassphrase: net.passphrase,
  })
    .addOperation(
      Operation.invokeContractFunction({
        contract: stones,
        function: 'mint',
        args: [new Address(to).toScVal()],
      }),
    )
    .setTimeout(60)
    .build()
  const ready = await stellar.ask((s) => s.prepareTransaction(t))
  ready.sign(maker)
  return send(stellar, ready)
}

const me = device(own.server, own.url)
await me.w.start()
await me.w.create('testnet')
await me.w.confirmKey()
const { owner = '', guard = '' } = me.w.get().wallet ?? {}
must('a wallet', !!owner)
const friend = Keypair.random().publicKey()
log('C', 'a wallet', owner)

async function until<T>(what: string, look: () => Promise<T | undefined>, tries = 40): Promise<T> {
  for (let i = 0; i < tries; i++) {
    const found = await look().catch(() => undefined)
    if (found) return found
    await pause(1_000)
  }
  throw new Error(`Never seen: ${what}`)
}
const theirs = async (held?: 'guard') =>
  (await own.server.collectibles('testnet', { owner, guard })).items.find((i) => i.held === held)
async function give(item: Item): Promise<Action> {
  const id = await me.w.pay(await me.w.prepare({ kind: 'give', item, to: friend }))
  for (let i = 0; i < 300; i++) {
    const a = me.w.get().actions.find((x) => x.id === id)
    if (a?.state === 'done') return a
    must(`not failed (${a?.no?.code} ${a?.no?.detail})`, a?.state !== 'failed')
    await pause(100)
  }
  throw new Error('Never done')
}

await Promise.all([mint(owner)])
const one = await until('one of theirs', () => theirs())
must('with its name and number', one.name === `Stone ${one.number}` && one.from === 'Test stones')
const r = await fetch(own.server.picture('testnet', one))
const drawing = await r.text()
must('and its picture', r.headers.get('content-type') === 'image/svg+xml' && drawing.startsWith('<svg'))
must(
  'that can’t run anything',
  (r.headers.get('content-security-policy') ?? '').includes("default-src 'none'"),
)
log('C', `${one.name} seen, with its picture (${drawing.length} letters)`)
const newest = async () => (await own.server.history('testnet', owner)).rows[0]
const came = await newest()
must('in the history, without the name a stranger gave it', came?.kind === 'received' && !came.item?.name)
must('as one nobody asked for', !!came?.item?.strange && !one.asked)
await own.server.findCollectible('testnet', { owner, guard }, one)
must('kept, so it’s one of theirs', !!(await until('it kept', async () => (await theirs())?.asked)))
must('and its name is told', (await newest())?.item?.name === one.name)
log('C', 'unasked for until it’s kept')

const no = await me.w.prepare({ kind: 'give', item: one, to: friend }).then(
  () => undefined,
  (e) => e,
)
must('without permission it stops before the passkey', no instanceof WouldFail)
log('C', 'not sent before the collection allows it', no.reason.code)

await me.w.change({ kind: 'collection', collection: stones })
const c = me.w.get().change
must(`allowed (${JSON.stringify(c?.stopped)})`, c?.step === 'done')
must('Stellar agrees', await mayGive(stellar, owner, guard, stones))
await me.w.seen()
log('C', 'the collection lets the wallet send it')

const sent = await give(one)
must('the friend has it', (await ownerOf(stellar, owner, one)) === friend)
log('C', `sent in ${((sent.since - sent.at) / 1000).toFixed(1)} s`, sent.end?.hash)
const left = await until('its row', async () => {
  const [row] = (await own.server.history('testnet', owner)).rows
  return row?.kind === 'sent' ? row : undefined
})
must('who and which', left.who === friend && left.item?.number === one.number)
must(
  'Stellar’s own history never had it',
  !(await readHistory(net, owner)).rows.some((x) => x.hash === left.hash),
)
must('gone from the list', !(await theirs()))
log('C', 'gone from the wallet, and in its history')

// A second change, as any device would make it, keeps the permission. And one that landed at the guard needs none.
await Promise.all([me.w.change({ kind: 'renew' }), mint(guard)])
must('renewed', me.w.get().change?.step === 'done')
await me.w.seen()
must('still allowed after a change', await mayGive(stellar, owner, guard, stones))
const its = await until('the one the guard has', () => theirs('guard'))
await give(its)
must('the friend has that too', (await ownerOf(stellar, owner, its)) === friend)
log('C', 'one that was sent to the guard itself goes out too')

await me.w.change({ kind: 'leave', to: Keypair.random().publicKey() })
must(`left (${JSON.stringify(me.w.get().change?.stopped)})`, me.w.get().change?.step === 'done')
must('and the guard can’t send from it anymore', !(await mayGive(stellar, owner, guard, stones)))
log('C', 'leaving took the permission back: PASSED')
own.kill()
process.exit(0)
