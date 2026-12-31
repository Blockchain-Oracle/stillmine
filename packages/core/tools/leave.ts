/**
 * `pnpm leave`: takes a wallet out of Stillmine with its 24 backup words, for the day we aren't there. It runs on their
 * own computer and asks Stellar only, never a server of ours. Afterwards the address opens with an ordinary key. That key
 * follows from the backup words, so however often this runs, and wherever it stopped, the paper they wrote stays right.
 * `pnpm leave mainnet` or `pnpm leave testnet` says which network, if both are in use.
 */
import { createInterface } from 'node:readline'
import { Writable } from 'node:stream'
import { sha256 } from '@noble/hashes/sha2.js'
import { concatBytes, utf8ToBytes } from '@noble/hashes/utils.js'
import { Account, Asset, Keypair, Operation, TransactionBuilder } from '@stellar/stellar-sdk'
import { isAddress } from '../src/address.ts'
import { secretsOf } from '../src/bring/keys.ts'
import { readTyped } from '../src/bring/words.ts'
import {
  approval,
  block,
  carry,
  codeKey,
  coinContract,
  connect,
  readAccount,
  readGuard,
  readPermissions,
  send,
  sleeps,
  type Tree,
  wake,
  withQuantumKey,
} from '../src/chain/index.ts'
import { hex } from '../src/chain/value.ts'
import { change, health, type Want } from '../src/change/index.ts'
import { BLOCKS, EARN, FIRST_NETWORK, LEND, NETWORKS, type NetworkId, RESERVE } from '../src/config/index.ts'
import {
  allOwed,
  hasAny,
  type PoolNow,
  prepareEarn,
  readLent,
  rewardIds,
  rewards,
} from '../src/earn/index.ts'
import type { Earn } from '../src/flow/action.ts'
import { type Keys, wipe } from '../src/keys/derive.ts'
import { sealingKey, signingKey } from '../src/keys/sign.ts'
import { ask as pick, secretIn, wordsOf } from '../src/keys/words.ts'
import { find, Unfinished } from '../src/make/index.ts'
import { fromUnits, showUnits, toUnits } from '../src/money.ts'
import { readAccount as holds } from '../src/read/index.ts'
import type { OurServer } from '../src/server/index.ts'

const network = NETWORKS[(process.argv[2] ?? FIRST_NETWORK) as NetworkId]
if (!network?.factory) {
  console.log('Stillmine isn’t on that network.')
  process.exit(1)
}
const stellar = connect(network)
const nobody = new Proxy({} as OurServer, {
  get: () => async () => {
    throw new Error('Nobody to ask')
  },
})

/** What's typed isn't shown while it's secret, and isn't kept in the terminal's history either way. */
let hidden = false
const screen = new Writable({
  write(text, _, done) {
    if (!hidden) process.stdout.write(text)
    done()
  },
})
// Without a history, or the Up arrow would show the words again.
const typed = createInterface({
  ...{ input: process.stdin, output: screen, terminal: !!process.stdin.isTTY, historySize: 0 },
})
/** What's true if it ends right now, however it ends. */
let stands = 'Nothing was changed.'
for (const by of [typed, process]) by.on('SIGINT', () => stop('Stopped.'))
const lines = typed[Symbol.asyncIterator]()
async function ask(question: string, secret = false): Promise<string> {
  process.stdout.write(`\n${question}\n> `)
  hidden = secret
  const { value, done } = await lines.next()
  hidden = false
  if (secret) console.log('(not shown)')
  if (done) stop('Stopped.')
  return String(value).trim()
}
const say = (text = '') => console.log(text)
function stop(why: string): never {
  say(`\n${why} ${stands}`)
  process.exit(1)
}
/** The small key needs this much to pay for one more step: what Stellar holds for it, and 0.7 XLM. */
const PAYER_LOW = 17_000_000n
/** A permission that ends within the hour is as good as ended. */
const SOON = 720
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms))
const codeOf = (id: string) => (id === 'native' ? 'XLM' : (id.split(':')[0] as string))
process.on('uncaughtException', (e) =>
  stop(`It stopped: ${e.message}. Check your connection and run this again with the same backup words.`),
)

say('Take your address out of Stillmine, with nobody’s help.')
say('This talks to Stellar and to nobody else. Run it on your own computer, from code you got yourself.')

const read = readTyped(await ask('Your 24 backup words from Stillmine, in order:', true), true)
const secret = read.is === 'words' ? secretIn(read.words) : undefined
if (!secret)
  stop(
    read.is === 'wrong-word'
      ? `Word ${read.at} isn’t one of the words: “${read.word}”.`
      : read.is === 'wrong-order'
        ? 'Those words don’t belong together. Check the order.'
        : 'Those aren’t Stillmine’s 24 backup words.',
  )
const keys: Keys = { signing: signingKey(secret), sealing: sealingKey(secret) }
const from = (what: string) => Uint8Array.from(sha256(concatBytes(utf8ToBytes(what), secret)))
/** Pays Stellar where the address can't pay for itself. The same words always make the same one. */
const payer = Keypair.fromRawEd25519Seed(from('stillmine/leave/payer/v1'))
/** The new key. Whoever learns it can't work back to the words it came from. */
const words = wordsOf(from('stillmine/leave/words/v1'))
wipe(secret)
const ordinary = async (words: string) => {
  const [seed] = await secretsOf(words, 1)
  return Keypair.fromRawEd25519Seed(Uint8Array.from(seed as Uint8Array))
}
let mine = await ordinary(words)
const KEEP =
  'Your address opens with your new words. To send the money on, run this again with your backup words.'

const wallet = await find(stellar, keys)
if (!wallet) stop('No wallet opens with these words.')
const { owner, guard } = wallet
const locked = { network: network.id, owner, guard }
if ((await health(stellar, nobody, locked)).stands === 'left') {
  stands = 'Nothing else was changed.'
  say(`\n${owner} has already left Stillmine.`)
  const { signers } = await readAccount(stellar, owner)
  const opens = (k: Keypair) => signers.some((s) => s.weight > 0 && s.id === hex(k.rawPublicKey()))
  if (opens(mine)) show('These 24 words open it. They’re the same as before:')
  else {
    say('It opens with the 24 words that Stillmine showed when you left.')
    while (!opens(mine)) {
      const typed = await ask('To send its money on, type those words. Or press Enter to stop here:', true)
      if (!typed) process.exit(0)
      const read = readTyped(typed, true)
      if (read.is === 'words') mine = await ordinary(read.words)
      if (!opens(mine)) say('Those don’t open it.')
    }
  }
  await onward()
  process.exit(0)
}
const held = await holds(network, owner)
say(`\nYour address: ${owner}`)
for (const c of held.coins.filter((c) => Number(c.amount) > 0))
  say(`  ${showUnits(toUnits(c.amount), 'en')} ${c.code}`)

const steps = {
  reading: 'Reading your address',
  storing: 'Getting the new key ready',
  opening: 'Opening the address',
  changing: { leave: 'Handing it over', renew: 'Renewing its permission' },
  done: 'Done',
}
/** A change to the address itself. It opens, changes and closes, and Stellar says when that's true. */
async function changes(want: Want & { kind: 'leave' | 'renew' }) {
  let last = ''
  await change({
    ...{ stellar, server: nobody, keys, wallet: locked, want },
    step: (s) => {
      const now = s === 'changing' ? steps[s][want.kind] : steps[s]
      if (now !== last) say(`${now}${s === 'done' ? '.' : ' …'}`)
      last = now
    },
  }).catch((e) => {
    if (e instanceof Unfinished && e.reason.code === 'too-little')
      stop(
        `Your address needs ${showUnits(e.reason.detail || '0', 'en')} XLM more for this. Send it some, then run this again.`,
      )
    throw e
  })
}

const xlmOf = async (who: string) => toUnits((await holds(network, who)).coins[0]?.amount ?? '0')
/** The guard can't pay Stellar's fee, so the small key does. It's asked for once, and again if it ever runs low. */
async function payerReady(more = 0n) {
  const need = PAYER_LOW + more
  if ((await xlmOf(payer.publicKey())) >= need) return
  if (network.friendbot) await fetch(`${network.friendbot}?addr=${payer.publicKey()}`)
  else {
    const asks = Number(more / 10_000_000n) + (more ? 4 : 3)
    say(`\nYour address can’t pay Stellar’s fee for that itself. Send ${asks} XLM from anywhere to`)
    say(`  ${payer.publicKey()}`)
    say('It’s yours: these words always make it. What’s left goes to your address at the end.')
  }
  say('Waiting for it …')
  while ((await xlmOf(payer.publicKey())) < need) await pause(4_000)
}
/**
 * Only the guard can get something out of the pool, and its code sleeps once nobody has paid for it for half a year.
 * Then it's woken here, for everybody who has a wallet.
 */
async function awake() {
  const code = (await readGuard(stellar, guard))?.code
  if (!code || !(await sleeps(stellar, code))) return
  const key = [codeKey(code)]
  const { fee } = await wake(stellar, payer, 1n, key)
  say(
    '\nStillmine’s contract is asleep, because nobody has paid Stellar to keep it. It has to be woken first.',
  )
  say(`That costs about ${showUnits(BigInt(fee), 'en')} XLM, once, and wakes it for everybody.`)
  await payerReady(BigInt(fee))
  say('Waking it …')
  const number = (await readAccount(stellar, payer.publicKey())).sequence + 1n
  await send(stellar, await wake(stellar, payer, number, key))
}
/** Something the guard does with the pool. */
async function does(what: Earn) {
  await payerReady()
  const ready = await prepareEarn(stellar, { owner, guard, what })
  const yes = withQuantumKey(
    approval(guard, ready.tree as Tree, ready.block + BLOCKS.approval),
    keys,
    network.passphrase,
  )
  const number = (await readAccount(stellar, payer.publicKey())).sequence + 1n
  await send(stellar, await carry(stellar, payer, number, ready.tree as Tree, [yes]))
}
const kept = (p: PoolNow, side: 'lent' | 'owed' | 'down') =>
  Object.entries(p.mine?.[side] ?? {}).filter(([, units]) => units > 0n)

let pool = await readLent(network, guard)
const blend = LEND[network.id].reward
const extra = held.coins.some((c) => c.id === blend) ? await rewards(stellar, guard, rewardIds(pool)) : 0n
const collects =
  extra >= EARN.pays &&
  (hasAny(pool) ||
    (
      await ask(
        `The lending pool also owes you ${showUnits(extra, 'en')} ${codeOf(blend)}. Type YES to collect it first, or press Enter to leave it there:`,
      )
    ).toUpperCase() === 'YES')
if (hasAny(pool) || collects) {
  const others = () => (pool.vaults ?? []).filter((v) => v.shares > 0n)
  if (hasAny(pool)) say('\nSomething of yours is still lent out or owed, and it comes home first:')
  for (const v of others())
    say(
      `  ${showUnits(v.mine, 'en')} ${codeOf(v.coin)} in ${v.id === 'pot' ? 'the traders’ pot' : 'a vault'}`,
    )
  for (const side of ['lent', 'down', 'owed'] as const)
    for (const [id, units] of kept(pool, side))
      say(
        `  ${showUnits(units, 'en')} ${codeOf(id)} ${{ lent: 'lent', down: 'put down for your loan', owed: 'that you owe' }[side]}`,
      )
  for (const [id, units] of kept(pool, 'owed')) {
    const have = toUnits(held.coins.find((c) => c.id === id)?.amount ?? '0') + (pool.mine?.lent[id] ?? 0n)
    if (have < allOwed(units))
      stop(
        `You owe more ${codeOf(id)} than your address has. Send it ${showUnits(allOwed(units) - have, 'en')} ${codeOf(id)} or more, then run this again.`,
      )
  }
  stands =
    'Your address is still yours, with the same passkey and backup words. Run this again with them: it carries on.'
  await awake()
  // The guard pays a loan back out of the address, and may do that only for as long as it has permission.
  const owes = kept(pool, 'owed').map(([id]) => coinContract(id, network.passphrase))
  if (owes.length) {
    const [now, may] = await Promise.all([block(stellar), readPermissions(stellar, owes, owner, guard)])
    if (may.some((m) => m.amount === 0n || m.until < now + SOON)) await changes({ kind: 'renew' })
  }
  for (const v of others()) {
    // Whoever put money in a moment ago waits, and nothing here can make that shorter.
    const wait = (v.from ?? 0) * 1_000 - Date.now()
    if (wait > 0)
      say(
        `It gives nothing back until ${new Date((v.from ?? 0) * 1_000).toLocaleTimeString('en')}. Waiting …`,
      )
    if (wait > 0) await pause(wait + 10_000)
    say(`Taking out ${codeOf(v.coin)} …`)
    await does({
      ...{ kind: 'earn', does: 'take-out', vault: v.id, coin: { id: v.coin, code: codeOf(v.coin) } },
      ...{ amount: '0', all: true },
    })
  }
  for (let i = 0; others().length && i < 20; i++, await pause(1_500)) pool = await readLent(network, guard)
  if (others().length) stop('A vault still has something of yours.')
  // What's lent may be what pays the loan back, and what was put down only comes home once nothing is owed.
  for (const [side, how] of [
    ['lent', 'take-out'],
    ['owed', 'pay-back'],
    ['down', 'take-back'],
  ] as const) {
    for (const [id, units] of kept(pool, side)) {
      say(`${{ owed: 'Paying back', down: 'Taking back', lent: 'Taking out' }[side]} ${codeOf(id)} …`)
      const amount = side === 'owed' ? allOwed(units) : 0n
      await does({
        ...{ kind: 'earn', does: how, coin: { id, code: codeOf(id) } },
        ...{ amount: amount.toString(), all: true },
      })
    }
    // One of Stellar's servers can be a few blocks behind, and the next step needs this one to be seen.
    for (let i = 0; kept(pool, side).length && i < 20; i++, await pause(1_500))
      pool = await readLent(network, guard)
    if (kept(pool, side).length) stop('The pool still has something of yours.')
  }
  if (collects) {
    say('Collecting what the pool pays on top …')
    const coin = { id: blend, code: codeOf(blend) }
    await does({ kind: 'earn', does: 'collect', coin, amount: '0', ids: rewardIds(pool) })
  }
}

show('Your new key. Write these 24 words down, in this order.')
const each = words.split(' ')
for (const n of pick(2))
  while ((await ask(`Word ${n}?`)).toLowerCase() !== each[n - 1]) say('That isn’t it. Look at your paper.')

say(`\nFrom now on the new words open ${owner}. Your passkey doesn’t any more.`)
say('It’s an ordinary address again, not quantum-safe.')
say('Keep your backup words just as safe: with them, this tool shows the new ones again, to anybody.')
if ((await ask('Type LEAVE to hand it over, or anything else to stop:')).toUpperCase() !== 'LEAVE')
  stop('Stopped.')

stands =
  'Keep both papers: either your backup words or your new ones open your address now. Run this again with your backup words. It carries on, and the new words stay the same.'
await changes({ kind: 'leave', to: mine.publicKey() })
stands = KEEP
wipe(keys.signing, keys.sealing)
say(`\n${owner} opens with your new words now.`)
await onward()
process.exit(0)

function show(why: string) {
  say(`\n${why}\n`)
  const all = words.split(' ')
  for (let i = 0; i < 24; i += 4)
    say(
      all
        .slice(i, i + 4)
        .map((w, j) => `${String(i + j + 1).padStart(2)} ${w.padEnd(10)}`)
        .join(' '),
    )
}

/** One ordinary transaction, signed by one ordinary key. */
async function classic(by: Keypair, from: string, operation: ReturnType<typeof Operation.payment>) {
  const { sequence } = await readAccount(stellar, from)
  const t = new TransactionBuilder(new Account(from, sequence.toString()), {
    fee: '100000',
    networkPassphrase: network.passphrase,
  })
    .addOperation(operation)
    .setTimeout(120)
    .build()
  t.sign(by)
  return send(stellar, t)
}

/** Everything another address of theirs can take. The old one stays open: closed, its old key could come back. */
async function onward() {
  stands = KEEP
  // What the small key has left comes home. If it doesn't, the next run tries again.
  if ((await holds(network, payer.publicKey())).opened)
    await classic(payer, payer.publicKey(), Operation.accountMerge({ destination: owner })).catch(
      () => undefined,
    )
  say('\nFew wallets can open an address whose key isn’t its own, so most people send the money on.')
  say('Do it soon if anybody else has seen your backup words: they could work out the new ones.')
  for (;;) {
    say('\nNever an exchange’s address: this can’t add a memo, and without one the money can be lost there.')
    const to = (
      await ask('Send it all to another address of yours? Paste it, or press Enter to stop here:')
    ).toUpperCase()
    if (!to) return say(`\n${KEEP}`)
    if (!isAddress(to) || to === owner) {
      say('That isn’t another Stellar address.')
      continue
    }
    const [there, here] = await Promise.all([holds(network, to), holds(network, owner)])
    if (there.memo) {
      say('That address needs a memo, like an exchange’s. Use one from a wallet of your own.')
      continue
    }
    const spare =
      toUnits(here.coins[0]?.amount ?? '0') - toUnits(here.offered) - BigInt(2 + here.things) * RESERVE.each
    // The most this may cost is one more small part of an XLM, per thing it does.
    const free = spare - BigInt(here.coins.length) * 100_000n
    const full = here.coins.slice(1).filter((c) => toUnits(c.amount) > 0n)
    const goes = full.filter((c) => there.coins.some((x) => x.id === c.id))
    const stays = full.filter((c) => !goes.includes(c)).map((c) => c.code)
    if (!there.opened && free < RESERVE.opens) {
      say('Nobody has opened that address yet, and there isn’t enough XLM here to do it.')
      continue
    }
    if (!goes.length && free <= 0n) {
      say('There’s nothing here that it can take.')
      continue
    }
    say(`\nTo ${to}:`)
    if (free > 0n) say(`  ${showUnits(free, 'en')} XLM`)
    for (const c of goes) say(`  ${showUnits(toUnits(c.amount), 'en')} ${c.code}`)
    if (stays.length)
      say(
        `It can’t take ${stays.join(', ')} yet. Add ${stays.length > 1 ? 'them' : 'it'} there first to send everything.`,
      )
    say('Only send it if you hold the key to that address. Nobody can bring it back.')
    if ((await ask('Type SEND to send it, or anything else for another address:')).toUpperCase() !== 'SEND')
      continue
    // Each on its own, so one that's refused doesn't hold up the others. XLM last: it pays for them.
    for (const c of goes)
      await classic(
        ...[mine, owner],
        Operation.payment({ destination: to, asset: new Asset(c.code, c.issuer), amount: c.amount }),
      ).then(
        () => say(`Sent ${c.code}.`),
        () => stays.push(c.code),
      )
    const amount = fromUnits(free)
    if (free > 0n)
      await classic(
        ...[mine, owner],
        there.opened
          ? Operation.payment({ destination: to, asset: Asset.native(), amount })
          : Operation.createAccount({ destination: to, startingBalance: amount }),
      ).then(
        () => say('Sent XLM.'),
        () => stays.push('XLM'),
      )
    if (stays.length)
      return say(
        `\nStill at your old address: ${stays.join(', ')}. To send that on as well, run this again with your backup words.`,
      )
    return say(
      '\nAll of it is sent. Your old address keeps the little XLM that Stellar holds while it’s open.',
    )
  }
}
