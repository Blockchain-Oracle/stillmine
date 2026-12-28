/**
 * The wallet itself, as the screens use it, on testnet: words saved, everything lost, back with the words, a second
 * device let in by link, the first one cut off, a coin added, and leaving. Two "devices" with their own storage.
 * `pnpm prove:wallet`, or one half of it with `lost` or `coins` and its own PORT.
 */

import { Account, Keypair, Operation, TransactionBuilder } from '@stellar/stellar-sdk'
import { asset, readAccount, send } from '../src/chain/index.ts'
import { letters, pairingText, readPairing } from '../src/change/index.ts'
import type { Action } from '../src/flow/index.ts'
import type { Passkeys } from '../src/keys/passkey.ts'
import { newWords } from '../src/keys/words.ts'
import { createWallet, type Kept, type Wallet } from '../src/wallet/index.ts'
import { house } from './house.ts'
import { fund, log, must, stellar } from './kit.ts'

const own = house(Number(process.env.PORT ?? 8797))
await own.up()

/** Passkeys that live in memory. The real ones need a person. */
function keyring(): Passkeys {
  const all = new Map<string, Uint8Array>()
  const read = async (id = [...all.keys()].at(-1)) => {
    const secret = all.get(id ?? '')
    if (!id || !secret) throw new Error('No such passkey')
    return { id, secret: Uint8Array.from(secret) }
  }
  return {
    available: async () => true,
    read,
    create: async (name) => {
      const id = `${name} ${all.size}`
      all.set(id, crypto.getRandomValues(new Uint8Array(32)))
      return read(id)
    },
  }
}
function device(
  passkeys = keyring(),
  kept?: Kept,
): { w: Wallet; kept: () => Kept | undefined; passkeys: Passkeys } {
  let on = kept
  const done = new Map<string, Action>()
  const w = createWallet({
    keep: {
      read: async () => structuredClone(on),
      write: async (k) => {
        on = structuredClone(k)
      },
    },
    store: { all: async () => [...done.values()], save: async (a) => void done.set(a.id, a) },
    passkeys,
    server: own.server,
    base: own.url,
  })
  return { w, kept: () => on, passkeys }
}
const never = new AbortController().signal

/** A coin only counts once someone holds it. */
async function issue(issuer: Keypair, holder: Keypair, coin: string) {
  const { sequence } = await readAccount(stellar, issuer.publicKey())
  const t = new TransactionBuilder(new Account(issuer.publicKey(), sequence.toString()), {
    fee: '10000',
    networkPassphrase: stellar.network.passphrase,
  })
    .addOperation(Operation.changeTrust({ asset: asset(coin), source: holder.publicKey() }))
    .addOperation(Operation.payment({ destination: holder.publicKey(), asset: asset(coin), amount: '100' }))
    .setTimeout(60)
    .build()
  t.sign(issuer, holder)
  await send(stellar, t)
}

/** A new wallet on a device of its own. */
async function made() {
  const d = device()
  await d.w.start()
  await d.w.create('testnet')
  await d.w.confirmKey()
  must(`made ${JSON.stringify(d.w.get().stopped ?? '')}`, d.w.get().phase === 'open' && !!d.w.get().wallet)
  return d
}

async function lost() {
  const phone = await made()
  const { wallet } = phone.w.get()
  must('and asks for backup words', wallet?.words === undefined)
  log('W', 'wallet made', wallet?.owner)

  const words = newWords()
  await phone.w.saveWords(words)
  must('words saved', phone.w.get().wallet?.words === 'saved')
  must('two keys', (await phone.w.health()).keys.length === 2)
  log('W', '24 words saved, as a key of their own')
  const paper = (d: ReturnType<typeof device>) =>
    Object.entries(d.w.get().wallet?.keys ?? {}).find(([, k]) => k.is === 'words')?.[0] ?? ''
  must('and they can be read again', (await phone.w.wordsAgain(paper(phone))) === words)

  // Everything lost. A new device, with nothing but the words.
  const second = device()
  await second.w.start()
  must('someone else’s words find nothing', !(await second.w.whose('testnet', newWords())))
  const found = await second.w.whose('testnet', words)
  must('the words find the same address', found?.owner === wallet?.owner && !!found?.done)
  await second.w.restore(await second.w.makeKey(found?.owner ?? ''))
  must(
    'and it’s open, with no reminder',
    second.w.get().phase === 'open' && second.w.get().wallet?.words === 'saved',
  )
  must('which has them to read too', (await second.w.wordsAgain(paper(second))) === words)
  log('W', 'lost everything, back with the words alone')

  // A laptop, by link.
  const laptop = device()
  await laptop.w.start()
  const link = readPairing(pairingText(await second.w.invite('Phone')))
  if (!link) throw new Error('Not a link')
  let theirs = ''
  let agree = () => {}
  const joining = laptop.w.makeKey(second.w.get().wallet?.owner ?? '').then((k) =>
    laptop.w.join(
      link,
      k,
      (l) => {
        theirs = l
        return new Promise<void>((yes) => {
          agree = yes
        })
      },
      never,
      'Laptop',
    ),
  )
  const code = await second.w.code(link, never)
  if (!code) throw new Error('No code')
  must('both show the same letters', letters(link.guard, code) === theirs)
  await second.w.letIn(code)
  // Let in, but nobody has said the letters match yet: the wallet mustn't show.
  await new Promise((d) => setTimeout(d, 5_000))
  must('it waits for "They match"', laptop.w.get().phase !== 'open')
  agree()
  await joining
  must('the laptop is in', laptop.w.get().phase === 'open' && laptop.w.get().wallet?.words === 'saved')
  const [phoneKey, laptopKey] = [second, laptop].map((d) => d.w.get().wallet?.key ?? '')
  must('each can tell the other apart', second.w.get().wallet?.keys?.[laptopKey as string]?.on === 'Laptop')
  must('both ways', laptop.w.get().wallet?.keys?.[phoneKey as string]?.on === 'Phone')
  log('W', `laptop let in by link, letters ${theirs}`)

  const file = JSON.parse(await laptop.w.renewals()) as { renewals: { from: string; block: number }[] }
  must('four renewals to take along', file.renewals.length === 4 && file.renewals.every((r) => r.block > 0))
  log('W', `renewals saved as a file, the first from ${file.renewals[0]?.from}`)

  // The phone is stolen.
  const seen = (await laptop.w.health()).keys
  await laptop.w.change({ kind: 'remove', keys: [wallet?.key ?? ''], keep: seen })
  must('done', laptop.w.get().change?.step === 'done' && !laptop.w.get().change?.stopped)
  await laptop.w.seen()
  await phone.w.change({ kind: 'renew' })
  must('the stolen phone is refused', phone.w.get().change?.stopped?.code === 'key-removed')
  log('W', 'the stolen phone is cut off, and says so')

  // It never had them, only heard that there are some.
  must('the laptop has no copy of the words', !laptop.w.get().wallet?.keys?.[paper(laptop)]?.copy)
  await second.w.replace(await second.w.makeKey(wallet?.owner ?? ''))
  must('a new passkey reads them as well', (await second.w.wordsAgain(paper(second))) === words)
  log('W', 'moved to a new passkey, and the words went along')
}

async function coins() {
  const [issuer, holder] = await Promise.all([fund(), fund()])
  const coin = `NEW:${issuer.publicKey()}`
  const second = `NEXT:${issuer.publicKey()}`
  await issue(issuer, holder, coin)
  await issue(issuer, holder, second)
  const laptop = await made()
  await laptop.w.change({ kind: 'coin', coin })
  log(
    'W',
    `coin: ${JSON.stringify(laptop.w.get().change?.stopped ?? 'done')} ${JSON.stringify(await laptop.w.health())}`,
  )
  must(
    'the coin is in',
    (await laptop.w.health()).coins.some((c) => c.id === coin && c.until > 0),
  )
  must('fine', (await laptop.w.health()).stands === 'fine')
  await laptop.w.seen()
  log('W', 'a coin added while locked')

  // Closed right after handing over: opened again, it shows how it ended.
  const { change } = laptop.w
  const running = change({ kind: 'coin', coin: second })
  // The moment the page says it can be closed.
  while (laptop.w.get().change?.step !== 'opening') await new Promise((d) => setTimeout(d, 50))
  const again = device(laptop.passkeys, laptop.kept())
  await again.w.start()
  must('it knows something is running', !!again.w.get().change)
  while (again.w.get().change?.step !== 'done') {
    must('not stopped', !again.w.get().change?.stopped)
    await new Promise((d) => setTimeout(d, 300))
  }
  must(
    'the second coin is in',
    (await again.w.health()).coins.some((c) => c.id === second && c.until > 0),
  )
  must('nothing left to follow', !Object.keys(again.kept()?.changes ?? {}).length)
  await running
  log('W', 'closed halfway, opened again: it shows the end')

  await again.w.change({ kind: 'leave', to: Keypair.random().publicKey() })
  must('left', (await again.w.health()).stands === 'left' && again.w.get().change?.step === 'done')
  await again.w.seen()
  must('this device forgot it', again.w.get().phase === 'none' && !again.kept()?.wallets.length)
  log('C', 'left Stillmine')
}

// One after another: only one window of a browser may make a wallet at a time, and here every device is one window.
for (const run of [lost, coins].filter((f) => !process.argv[2] || f.name === process.argv[2]))
  await run().then(
    () => log('', `${run.name} PASSED`),
    (e) => {
      log('', `${run.name} FAILED ${e?.stack}`)
      process.exitCode = 1
    },
  )
own.kill()
process.exit()
