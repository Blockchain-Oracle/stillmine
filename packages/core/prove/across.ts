/**
 * Dollars to another network and back, on the test networks, with a real protected wallet: out to a new address on Arc
 * with the page closed halfway, then home again from that very address, with the page closed and our server killed while
 * they're on their way. Arc takes dollars as its own fees, so nothing has to be begged for. `pnpm prove:across`
 * It signs there with `cast`, which stands in for somebody's own wallet.
 * `HAND=1`: only the way home without us. Our server is stopped for good, and the commands in the docs (check/late) finish it.
 */
import { execFileSync } from 'node:child_process'
import {
  Account,
  Asset,
  Keypair,
  Operation,
  type Transaction,
  TransactionBuilder,
} from '@stellar/stellar-sdk'
import { addressIn, bringHere, type OtherWallet } from '../src/across/bring.ts'
import { feeTo, wayIn } from '../src/across/circle.ts'
import type { Coming } from '../src/across/coming.ts'
import { holdsThere } from '../src/across/from-solana.ts'
import { inLetters } from '../src/across/letters.ts'
import { feesThere, holds } from '../src/across/other.ts'
import { whoIs } from '../src/across/who.ts'
import { readAccount, send } from '../src/chain/index.ts'
import { type KinId, type OtherId, USDC } from '../src/config/index.ts'
import { placeAt } from '../src/config/others.ts'
import type { Action, Out, Swap } from '../src/flow/index.ts'
import { readHistory } from '../src/read/home.ts'
import { readAccount as money } from '../src/read/index.ts'
import { asTheirs } from '../src/read/rows.ts'
import { device } from './device.ts'
import { house } from './house.ts'
import { fund, log, must, net, ONE, stellar } from './kit.ts'

const own = house(Number(process.env.PORT ?? 8831))
const [bank] = await Promise.all([fund(), own.up()])
const pause = (ms: number) => new Promise((d) => setTimeout(d, ms))
const cast = (...args: string[]) => execFileSync('cast', args, { encoding: 'utf8' }).trim()
const usd = { id: USDC.testnet, code: 'USDC' }

const me = device(own.server, own.url)
await me.w.start()
await me.w.create('testnet')
await me.w.confirmKey()
const { owner = '', guard = '' } = me.w.get().wallet ?? {}
must('a wallet', !!owner)
{
  const { sequence } = await readAccount(stellar, bank.publicKey())
  const t: Transaction = new TransactionBuilder(new Account(bank.publicKey(), sequence.toString()), {
    fee: '10000',
    networkPassphrase: net.passphrase,
  })
    .addOperation(Operation.payment({ destination: owner, asset: Asset.native(), amount: '500' }))
    .setTimeout(60)
    .build()
  t.sign(bank)
  await send(stellar, t)
}
type Device = typeof me
const now = (d: Device, id: string) => d.w.get().actions.find((a) => a.id === id) as Action
async function until(what: string, ok: () => Promise<boolean> | boolean, seconds = 90, every = 250) {
  for (let i = 0; i < (seconds * 1_000) / every; i++) {
    if (await Promise.resolve(ok()).catch(() => false)) return
    await pause(every)
  }
  throw new Error(`Not true: ${what}`)
}
const dollars = async () =>
  BigInt(Math.round(Number((await money(net, owner)).coins.find((c) => c.id === usd.id)?.amount ?? 0) * 1e7))
const rows = async () => asTheirs((await readHistory(net, owner)).rows, guard)
const since = (t: number) => `${((Date.now() - t) / 1_000).toFixed(1)} s`

const swap: Swap = {
  ...{ kind: 'swap', coin: { id: 'native', code: 'XLM' }, into: usd, amount: String(100n * ONE), moves: 100 },
  ...{ gets: '0', least: '0', route: '' },
}
const first = await me.w.pay(await me.w.prepare(swap))
await until('some dollars', () => now(me, first).state === 'done')
await until('and they show', async () => (await dollars()) > 0n)
const had = await dollars()
log('A', `a protected wallet with ${Number(had) / 1e7} dollars`, owner)

/** Somebody's own wallet there. */
const key = `0x${Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('hex')}`
const there = cast('wallet', 'address', '--private-key', key) as `0x${string}`
const asked: string[] = []
const theirs = (at: KinId): OtherWallet => {
  const { rpc, chain } = placeAt('testnet', at)
  let on = 1
  return {
    request: async ({ method, params = [] }) => {
      asked.push(method)
      if (method === 'eth_requestAccounts' || method === 'eth_accounts') return [there.toLowerCase()]
      if (method === 'eth_chainId') return `0x${on.toString(16)}`
      if (method === 'wallet_switchEthereumChain') {
        const { chainId } = params[0] as { chainId: string }
        // It has never heard of this network, and says so the way they do.
        if (!asked.includes('wallet_addEthereumChain'))
          throw { code: -32_603, data: { originalError: { code: 4_902 } } }
        on = Number(chainId)
        return null
      }
      if (method === 'wallet_addEthereumChain') return null
      const { to, data } = params[0] as { to: string; data: string }
      must(`it's on the right network (${on})`, on === chain)
      return cast(...['send', to, data, '--rpc-url', rpc[0] ?? '', '--private-key', key, '--async'])
    },
  }
}

/** Somebody on Solana that nobody has ever paid. */
const onSolana = inLetters(Keypair.random().rawPublicKey())
const hasThere = async (at: OtherId) =>
  (at === 'solana' ? await holdsThere('testnet', onSolana) : await holds('testnet', at, there)).units

/** Out, and what arrives there is what the page said. */
async function out(at: OtherId, amount: bigint, closes: boolean) {
  const to = at === 'solana' ? onSolana : there
  const [before, home, who] = [await hasThere(at), await dollars(), await whoIs('testnet', at, to)]
  let t = Date.now()
  const fee = await feeTo('testnet', at, who.opens)
  const what: Out = {
    ...{ kind: 'out', coin: usd, amount: String(amount), fee: String(fee) },
    ...{ there: at, to },
  }
  const p = await me.w.prepare(what)
  must('the fee in it is Circle’s own', (p.what as Out).fee === String(fee))
  must('and it says whether an account is opened', (p.what as Out).opens === who.opens)
  log('A', `${at}: ${Number((p.what as Out).fee) / 1e7} dollars to get there, tried out in ${since(t)}`)
  t = Date.now()
  const id = await me.w.pay(p)
  await until('it left Stellar', () => ['halfway', 'done'].includes(now(me, id).state))
  log('A', `left in ${since(t)}`, now(me, id).mid?.hash)
  let on: Device = me
  if (closes) {
    must('and isn’t there yet', now(me, id).state === 'halfway')
    // Closed: all that's left is what this browser wrote down.
    on = device(own.server, own.url, me.passkeys, me.kept(), new Map(structuredClone([...me.done])))
    await on.w.start()
    must('opened again, it’s still on its way', now(on, id)?.state === 'halfway')
  }
  await until('it arrived', () => now(on, id).state === 'done', 180)
  const { end } = now(on, id)
  log('A', `arrived after ${since(t)}`, end?.there)
  const sent = (amount - BigInt((p.what as Out).fee)) / 10n
  must(`exactly what the page said (${sent})`, (await hasThere(at)) - before === sent)
  await until('and home has that much less', async () => home - (await dollars()) === amount)
  await until('its line says where it went', async () => {
    const r = (await rows()).find((x) => x.hash === end?.hash)
    return (
      r?.kind === 'sent' &&
      r.across?.id === at &&
      r.across.who === (at === 'solana' ? to : to.toLowerCase()) &&
      !r.who
    )
  })
}
/** Nobody of ours is there anymore. What the docs say to type is typed here, letter for letter. */
async function byHand() {
  const [home, way] = [await dollars(), await wayIn('testnet', 'arc', 2_000_000n)]
  const wallet = theirs('arc')
  const hash = await bringHere({
    ...{ network: 'testnet', wallet, way, from: 'arc', on: () => {} },
    say: { id: '1'.repeat(32), owner, guard, from: 'arc', by: await addressIn(wallet), units: '2000000' },
    announce: (a) => own.server.announce('testnet', a),
  })
  own.kill()
  log('H', 'it left Arc, and our server is gone', hash)
  const words = async () => {
    const r = await fetch(`https://iris-api-sandbox.circle.com/v2/messages/26?transactionHash=${hash}`)
    const { messages } = (await r.json()) as {
      messages?: { status: string; message: string; attestation: string }[]
    }
    return messages?.[0]?.status === 'complete' ? messages[0] : undefined
  }
  await until('Circle vouches for it', async () => !!(await words()), 120, 1_000)
  const { message = '', attestation = '' } = (await words()) ?? {}
  // Any address with a little XLM may do it. This one is a stranger's.
  const typed = ['contract', 'invoke', '--network', 'testnet', '--source-account', bank.secret()]
  const said = ['--id', 'CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ', '--', 'mint_and_forward']
  const what = ['--message', message.slice(2), '--attestation', attestation.slice(2)]
  execFileSync('stellar', [...typed, ...said, ...what], { stdio: 'pipe' })
  await until('it’s home', async () => (await dollars()) - home === 20_000_000n, 30)
  log('H', 'the commands in the docs brought it home')
}
if (process.env.HAND) {
  await out('arc', 6n * ONE, false)
  await byHand()
  process.exit(0)
}

await out('arc', 6n * ONE, true)
await out('base', 2n * ONE, false)
// To somebody new, whose account for dollars is opened on the way. Then to the same one, who has it now.
await out('solana', 2n * ONE, true)
await out('solana', 2n * ONE, false)

/** Home again. `quiet`: the page closes before it can say that it's sent. */
async function back(at: KinId, units: bigint, quiet: boolean) {
  const home = await dollars()
  const [has, fees, way] = await Promise.all([
    holds('testnet', at, there),
    feesThere('testnet', at),
    wayIn('testnet', at, units),
  ])
  must('enough for the fees', has.fuel > fees)
  const wallet = theirs(at)
  const by = await addressIn(wallet)
  const id = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('hex')
  const steps: string[] = []
  const t = Date.now()
  const hash = await bringHere({
    ...{ network: 'testnet', wallet, way, from: at, on: (s) => steps.push(s) },
    say: { id, owner, guard, from: at, by, units: String(units) },
    announce: (a) => own.server.announce('testnet', a),
  })
  log('A', `${at}: ${steps.join(', ')} in ${since(t)}`, hash)
  const heard: Coming[] = []
  me.w.onComing((_, to, c) => to === owner && heard.push(c))
  if (quiet) {
    own.kill()
    log('A', 'the page is closed, and our server is killed')
    await pause(3_000)
    await own.up()
  } else must('told', (await own.server.sent('testnet', id, hash)).ok)
  await until('our server saw it leave', async () => {
    const c = (await own.server.coming('testnet', owner)).find((x) => x.id === id)
    return !!c && c.hash === hash && c.by === by && BigInt(c.units) === units
  })
  await until('it’s home', async () => (await dollars()) - home === units * 10n, 180)
  log('A', `home after ${since(t)}`)
  await until('its line says where it came from', async () => {
    const r = (await rows()).find((x) => x.kind === 'received' && x.across?.id === at)
    return r?.across?.who === there.toLowerCase() && Number(r.amount) * 1e6 === Number(units)
  })
  // The money can be seen a moment before our server has heard that its own transaction went through.
  await until('our server knows it’s over', async () => {
    const c = await own.server.comingAt('testnet', id)
    return c?.state === 'here' && !!c.here
  })
  if (!quiet)
    must(
      'and the page heard so',
      heard.some((x) => x.id === id && x.state === 'here'),
    )
}
await back('arc', 3_000_000n, true)
must('it was told about the network', asked.includes('wallet_addEthereumChain'))
await back('arc', 1_000_000n, false)

// Nobody gets our server to look for somebody else's, or for nothing.
const say = {
  id: '0'.repeat(32),
  owner,
  guard,
  from: 'arc',
  by: there,
  units: '5000000',
  quick: false,
} as const
must('less than a dollar isn’t brought', !(await own.server.announce('testnet', { ...say, units: '10' })).ok)
must(
  'nor to an address that isn’t this wallet’s',
  !(await own.server.announce('testnet', { ...say, owner: bank.publicKey() })).ok,
)
must('a real one can be said', (await own.server.announce('testnet', say)).ok)
const list = await own.server.coming('testnet', owner)
must('and shows to nobody until it leaves', !list.some((c) => c.id === say.id) && list.length === 2)

log('A', 'all of it holds')
process.exit(0)
