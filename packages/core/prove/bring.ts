/**
 * An address with a life already: coins, an open offer, a coin nobody made a contract for, two live permissions, money
 * that waits to be picked up, a loan, and an owner who keeps using it halfway or changes their mind. Brought in with
 * its real words, through our own server.
 */
import {
  Account,
  Address,
  Asset,
  Claimant,
  Keypair,
  Operation,
  Transaction,
  TransactionBuilder,
} from '@stellar/stellar-sdk'
import { isClean, look, openedBy, yesses } from '../src/bring/index.ts'
import {
  approval,
  asOwner,
  block,
  carry,
  leaseEnd,
  type OldKey,
  payment,
  readAccount,
  readPermissions,
  send,
  signedByThem,
  type Tree,
} from '../src/chain/index.ts'
import { address, i128, list, struct, u32 } from '../src/chain/value.ts'
import { LENDING, USDC } from '../src/config/index.ts'
import { type Agreed, begin, finish, protectedNow, type Step, Unfinished, undo } from '../src/make/index.ts'
import { fromUnits } from '../src/money.ts'
import { freeXlm } from '../src/send/check.ts'
import { ourServer } from '../src/server/index.ts'
import { fund, log, must, net, ONE, Payer, Person, refused, stellar, XLM } from './kit.ts'
import { pay } from './wallet.ts'

const server = ourServer(process.env.API ?? 'http://localhost:8787')
const who = process.argv[2] ?? 'all'

async function classic(key: Keypair, ...operations: Parameters<TransactionBuilder['addOperation']>[0][]) {
  const a = await readAccount(stellar, key.publicKey())
  const t = new TransactionBuilder(new Account(key.publicKey(), a.sequence.toString()), {
    fee: '1000',
    networkPassphrase: net.passphrase,
  }).setTimeout(60)
  for (const o of operations) t.addOperation(o)
  const built = t.build()
  built.sign(key)
  return send(stellar, built)
}
const own = async (key: Keypair, tree: Tree) =>
  send(
    stellar,
    await carry(stellar, key, (await readAccount(stellar, key.publicKey())).sequence + 1n, tree, [
      asOwner(tree),
    ]),
  )
const allow = async (coin: string, from: Keypair, to: string, amount: bigint): Promise<Tree> => ({
  contract: coin,
  function: 'approve',
  args: [address(from.publicKey()), address(to), i128(amount), u32(leaseEnd(await block(stellar)) - 1_000)],
  inside: [],
})

/** Fresh words every time, so nothing is ever brought in twice by mistake. */
async function someone() {
  const { generateMnemonic } = await import('@scure/bip39')
  const { wordlist } = await import('@scure/bip39/wordlists/english.js')
  const words = generateMnemonic(wordlist, 128)
  const { secretsOf } = await import('../src/bring/keys.ts')
  const [secret] = await secretsOf(words, 1)
  const key = await fund(Keypair.fromRawEd25519Seed(secret as Uint8Array<ArrayBuffer>))
  return { words, key }
}

async function lived(name: string) {
  const [{ words, key }, maker, thief] = await Promise.all([someone(), fund(), fund()])
  const [bare, plain] = [new Asset('BARE', maker.publicKey()), new Asset('PLAIN', maker.publicKey())]
  await classic(key, Operation.changeTrust({ asset: bare }), Operation.changeTrust({ asset: plain }))
  await classic(
    maker,
    ...[bare, plain].map((asset) =>
      Operation.payment({ destination: key.publicKey(), asset, amount: '500' }),
    ),
    Operation.createClaimableBalance({
      asset: plain,
      amount: '7',
      claimants: [new Claimant(key.publicKey(), Claimant.predicateUnconditional())],
    }),
  )
  await classic(
    key,
    Operation.manageSellOffer({
      selling: plain,
      buying: Asset.native(),
      amount: '100',
      price: '3',
      offerId: '0',
    }),
  )
  // One signed in their own transaction, one inside somebody else's.
  await own(key, await allow(XLM, key, thief.publicKey(), 50n * ONE))
  const hidden = await allow(XLM, key, maker.publicKey(), 70n * ONE)
  const { withOldKey } = await import('../src/chain/index.ts')
  const yes = withOldKey(approval(key.publicKey(), hidden, (await block(stellar)) + 50), key, net.passphrase)
  await new Payer(maker).call(hidden, [yes])
  log(name, `an address with 500 BARE, 500 PLAIN, one offer and two permissions: ${key.publicKey()}`)
  return { words, key, thief, maker, bare, plain }
}

/** What a thief with a permission does. */
const take = async (by: Keypair, owner: string) => {
  const tree = payment({ coin: XLM, guard: by.publicKey(), owner, to: by.publicKey(), amount: ONE })
  return own(by, tree)
}

/** Somebody's own wallet: it signs whole transactions and nothing else, a few seconds after it's asked. */
const theirWallet = (key: Keypair, asked: string[]): OldKey => ({
  address: key.publicKey(),
  theirs: true,
  sign: async (make, why) => {
    const t = await make()
    await new Promise((next) => setTimeout(next, 3_000))
    asked.push(why)
    const back = new Transaction(t.toXdr(), net.passphrase)
    back.sign(key)
    return signedByThem(t, back.toXdr(), key.publicKey())
  },
})

const looked = async (owner: string, mine?: string) =>
  look(stellar, owner, { known: await server.permissions('testnet', owner), ...(mine && { mine }) })

async function bring(
  name: string,
  stopAt: Step[] = [],
  halfway?: (step: Step, w: { key: Keypair; thief: Keypair }) => Promise<unknown>,
  changesTheirMind = false,
  outside = false,
) {
  const w = await lived(name)
  const owner = w.key.publicKey()
  const [first, ...more] = await openedBy(net, { words: w.words })
  must('one address behind the words', first?.address === owner && !more.length)

  const start = Date.now()
  const found = await looked(owner)
  log(
    name,
    `looked in ${Date.now() - start} ms: ${found.permissions.length} permissions, ${found.offers.length} offer, ${found.coins.filter((c) => c.bare).length} bare`,
  )
  must(
    'both permissions are found',
    found.permissions.length === 2 && found.permissions.every((p) => !p.stays),
  )
  must('the offer is found', found.offers.length === 1)
  must('coins without a contract are found', found.coins.filter((c) => c.bare).length === 2)
  must('money that waits is found', found.waiting.filter((x) => x.ready).length === 1)
  must('nothing stops it', !found.stop && found.dollars === 'fits')
  const { xlm: had } = await readAccount(stellar, owner)

  const me = new Person()
  const keys = { signing: me.signing, sealing: me.sealing }
  const agreed: Agreed = {
    coins: [...found.coins.map((c) => c.id), USDC.testnet],
    stays: [],
    leave: [],
  }
  const asked: string[] = []
  const theirs = outside ? theirWallet(w.key, asked) : undefined
  let making = begin(
    stellar,
    keys,
    Date.now(),
    outside
      ? { owner, by: { id: 'stand-in', name: 'Their wallet' }, ...agreed }
      : { secret: first?.secret as Uint8Array, ...agreed },
  )
  if (outside) must('their key isn’t kept anywhere', !making.old)
  const reached: Step[] = []
  const began = Date.now()
  for (const stop of changesTheirMind ? stopAt : [...stopAt, undefined]) {
    try {
      await finish({
        stellar,
        server,
        keys,
        making,
        ...(theirs && { theirs }),
        keep: (m) => {
          making = m
        },
        step: (s) => {
          if (reached.at(-1) !== s) {
            reached.push(s)
            log(name, s)
            if (halfway) void halfway(s, w).catch((e) => log(name, `halfway: ${String(e).slice(0, 80)}`))
          }
          if (s === stop) throw new Error('closed')
        },
      })
    } catch (e) {
      if ((e as Error).message !== 'closed') throw e
      log(name, `closed at ${stop}, then carried on`)
    }
  }
  if (changesTheirMind) return { ...w, me, keys, making, owner, theirs }
  log(name, `done in ${((Date.now() - began) / 1000).toFixed(0)} s: ${reached.join(', ')}`)
  must('protected', await protectedNow(stellar, owner, making.guard))
  if (outside) {
    log(name, `their wallet asked ${asked.length} times: ${asked.join(', ')}`)
    must('as many as we said it would', asked.length === yesses(found, 0))
    must('its safe is on our server too', (await server.safes('testnet', making.guard)).length > 0)
    must(
      'and so is whose guard it is',
      (await server.permissions('testnet', owner)).guards.includes(making.guard),
    )
  }

  const after = await looked(owner, making.guard)
  must('its key is off, and by us', after.stop === 'safe')
  must('nothing left to clean', isClean(after))
  must('no old permission still works', !after.permissions.length)
  if (!halfway) {
    const { xlm, things } = await readAccount(stellar, owner)
    const free = freeXlm(xlm, things)
    log(
      name,
      `${fromUnits(had)} XLM before, ${fromUnits(free)} to use now, and ${fromUnits(xlm - free)} of ours held`,
    )
    must('every bit of its XLM is there to use: no fee and no deposit came out of it', free === had)
  }
  const has = after.coins.map((c) => Number(c.amount))
  must('same coins, and the money that waited', has.includes(500) && has.includes(507))
  for (const t of [w.thief, w.maker]) {
    const why = await refused('an old permission', take(t, owner))
    log(name, `a permission from before is refused: ${why.message.slice(0, 60)}`)
  }
  await refused(
    'the real old key',
    classic(
      w.key,
      Operation.payment({ destination: w.thief.publicKey(), asset: Asset.native(), amount: '1' }),
    ),
  )
  const payer = new Payer(await fund())
  const wallet = { owner, guard: making.guard, oldKey: w.key, grants: [], renewals: [] }
  const { landed } = await pay(wallet, payer, me, w.thief.publicKey(), ONE)
  log(name, 'the same address pays with the new key', landed.hash)
  const both = [w.bare, w.plain].map((c) => c.contractId(net.passphrase))
  const allowed = await readPermissions(stellar, both, owner, making.guard)
  must(
    'both coins can be sent',
    allowed.every((p) => p.amount > 0n),
  )
  return { ...w, me, keys, making, owner, theirs }
}

/** Stops right before the last step, changes their mind, and goes on with the old wallet as if nothing happened. */
async function undone(name: string, outside = false) {
  const w = await bring(name, ['locking'], undefined, true, outside)
  const coins = (w.making.brought?.coins ?? []).map((id) =>
    (id === 'native' ? Asset.native() : new Asset(...(id.split(':') as [string, string]))).contractId(
      net.passphrase,
    ),
  )
  const allowed = async () =>
    (await readPermissions(stellar, coins, w.owner, w.making.guard)).filter((p) => p.amount > 0n).length
  must('our guard could move every coin', (await allowed()) === coins.length)
  const p = { stellar, keys: w.keys, making: w.making, ...(w.theirs && { theirs: w.theirs }) }
  must('not while something can still land', (await undo(p)) === 'too-early')
  must('then it’s undone', (await undo({ ...p, making: { ...w.making, ends: 0 } })) === 'undone')
  must('our guard can move nothing', (await allowed()) === 0)
  const one = Operation.payment({ destination: w.thief.publicKey(), asset: Asset.native(), amount: '1' })
  log(name, 'the old key still pays', (await classic(w.key, one)).hash)
}

const all = {
  /** Everything at once, straight through. */
  whole: () => bring('whole'),
  /** Closed at every step. */
  closed: () => bring('closed', ['cleaning', 'protecting', 'locking']),
  /** The old wallet pays someone while the guard is being set up, and lets someone take its XLM as the key goes off. */
  busy: async () => {
    const paid = new Set<Step>()
    await bring('busy', [], async (step, w) => {
      if (!['protecting', 'locking'].includes(step) || paid.has(step)) return
      paid.add(step)
      if (step === 'locking') {
        const { hash } = await own(w.key, await allow(XLM, w.key, w.thief.publicKey(), 9n * ONE))
        return log('busy', 'the old wallet lets someone take its XLM, in the last moment', hash)
      }
      const one = Operation.payment({ destination: w.thief.publicKey(), asset: Asset.native(), amount: '1' })
      const { hash } = await classic(w.key, one)
      log('busy', `the old wallet pays someone at "${step}"`, hash)
    })
  },
  /** The same, with its key in their own wallet the whole time. */
  outside: () => bring('outside', [], undefined, false, true),
  undone: () => undone('undone'),
  'outside-undone': () => undone('outside-undone', true),
  /** Borrowed money can't be paid back once the old key is off, so it stops before anything changes. */
  owes: async () => {
    const key = await fund()
    const owner = key.publicKey()
    const [pool] = LENDING.testnet.pools as [string]
    const request = (type: number, amount: bigint) =>
      struct({ request_type: u32(type), address: address(XLM), amount: i128(amount) })
    const self = new Address(owner).toScVal()
    const args = [self, self, self, list([request(2, 200n * ONE), request(4, 5n * ONE)])]
    const a = await readAccount(stellar, owner)
    const draft = new TransactionBuilder(new Account(owner, a.sequence.toString()), {
      fee: '100000',
      networkPassphrase: net.passphrase,
    })
      .addOperation(Operation.invokeContractFunction({ contract: pool, function: 'submit', args }))
      .setTimeout(60)
      .build()
    const t = await stellar.ask((s) => s.prepareTransaction(draft))
    t.sign(key)
    log('owes', 'lends 200 XLM and borrows 5', (await send(stellar, t)).hash)
    const found = await looked(owner)
    must(
      'the loan is found',
      found.places.some((x) => x.of === 'owes' && x.name === 'Blend'),
    )
    must('and it stops us', found.stop === 'owes')
    const me = new Person()
    const keys = { signing: me.signing, sealing: me.sealing }
    const brought = { secret: new Uint8Array(key.rawSecretKey()), coins: ['native'], stays: [], leave: [] }
    const making = begin(stellar, keys, Date.now(), brought)
    const why = await finish({ stellar, server, keys, making }).catch((e) => e)
    must('even if the screen let it through', why instanceof Unfinished && why.reason.detail === 'owes')
    must('its old key is still on', (await readAccount(stellar, owner)).oldKey === 1)
    log('owes', 'stopped with its key still on')
  },
}
const chosen = who === 'all' ? Object.keys(all) : who.split(',')
await Promise.all(chosen.map((n) => all[n as keyof typeof all]()))
log('all', 'proved')
