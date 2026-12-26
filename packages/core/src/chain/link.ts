/**
 * The address behind a money link. Whoever has the link has its key, and can pay the money out to any address. The
 * papers here were signed when it was sent: they only bring it home, and Stellar refuses them before their minute.
 */
import {
  Account,
  type Keypair,
  Memo,
  Operation,
  type Transaction,
  TransactionBuilder,
} from '@stellar/stellar-sdk'
import { atMinute, BLOCKS, HELPER, LINK } from '../config/index.ts'
import type { ByLink } from '../flow/action.ts'
import { fromUnits } from '../money.ts'
import { asset } from './coin.ts'
import {
  canTake,
  type HelperNow,
  helperNow,
  inBase64,
  inside,
  isEmpty,
  shortly,
  startOf,
  type Try,
} from './helper.ts'
import type { Stellar } from './stellar.ts'

/** `back` closes the address. `give` only moves the money: a coin's line can't be closed with a speck on it. */
export type WayHome = 'back' | 'give'
export type Lent = Omit<ByLink, 'papers'> & { owner: string }

export const waysHome = (coin: string): readonly WayHome[] =>
  coin === 'native' ? ['back'] : ['back', 'give']

/**
 * An address starts at the number of its first block, and taking or cancelling only adds one to that. So a paper numbered
 * for a block after its approval ended works whichever block that was, until one of these has been used.
 */
const blockOf = (l: Pick<Lent, 'from'>, nth: number) => l.from + BLOCKS.approval + 2 + nth

export function homePaper(l: Lent, way: WayHome, nth: number, passphrase: string): Transaction {
  const number = startOf(blockOf(l, nth))
  const t = new TransactionBuilder(new Account(l.helper, (number - 1n).toString()), {
    fee: String(HELPER.fee),
    networkPassphrase: passphrase,
    timebounds: { minTime: atMinute(l.until) / 1000, maxTime: 0 },
  }).setMinAccountSequence('0')
  if (l.coin !== 'native') {
    const amount = fromUnits(BigInt(l.amount))
    t.addOperation(Operation.payment({ destination: l.owner, asset: asset(l.coin), amount }))
    if (way === 'back') t.addOperation(Operation.changeTrust({ asset: asset(l.coin), limit: '0' }))
  }
  if (way === 'back') t.addOperation(Operation.accountMerge({ destination: l.owner }))
  return t.build()
}

export function signHome(l: Lent, key: Keypair, passphrase: string): ByLink['papers'] {
  const all = (way: WayHome) =>
    Array.from({ length: LINK.papers }, (_, i) => inBase64(key.sign(homePaper(l, way, i, passphrase).hash())))
  return { back: all('back'), ...(l.coin !== 'native' && { give: all('give') }) }
}

/** The next paper that can work, signed. Nothing when they've all been used: from there only the passkey can. */
export function nextHome(
  l: Lent & Pick<ByLink, 'papers'>,
  now: HelperNow,
  passphrase: string,
): Transaction | undefined {
  const way: WayHome = l.coin !== 'native' && now.holds > BigInt(l.amount) ? 'give' : 'back'
  const signed = l.papers[way] ?? []
  const nth = signed.findIndex((_, i) => startOf(blockOf(l, i)) > now.sequence)
  if (nth < 0) return undefined
  const t = homePaper(l, way, nth, passphrase)
  t.addSignature(l.helper, signed[nth] ?? '')
  return t
}

/**
 * How a link stands once its date has come: the paper to send, or why there's none. `over`: nothing is there any more.
 * `later`: its owner can't be given this coin just now, and a paper that's refused is used up.
 */
export async function dueHome(
  stellar: Stellar,
  l: Lent & Pick<ByLink, 'papers'>,
): Promise<Transaction | 'over' | 'later' | 'used-up'> {
  const [now, may] = await Promise.all([helperNow(stellar, l), canTake(stellar, l.coin, l.owner)])
  if (isEmpty(l, now)) return 'over'
  return may ? (nextHome(l, now, stellar.network.passphrase) ?? 'used-up') : 'later'
}

/**
 * Pays out what's behind a link, and closes its address. Everything there of the coin goes to them, and the bit of XLM
 * goes home, unless the sender's address is gone. Two at once carry the same number, so only one can land. Nothing if
 * the money has gone already. With `closes` off it only pays: a speck that lands just before would stop the closing.
 */
export async function takingOut(
  stellar: Stellar,
  key: Keypair,
  what: { coin: string; amount: string; owner: string },
  to: string,
  closes = true,
): Promise<Try | undefined> {
  const helper = key.publicKey()
  const [now, theirs] = await Promise.all([
    helperNow(stellar, { helper, coin: what.coin }),
    canTake(stellar, 'native', what.owner),
  ])
  if (inside(what.coin, now) < BigInt(what.amount)) return undefined
  const native = what.coin === 'native'
  const units = native ? BigInt(what.amount) : now.holds
  const t = shortly(stellar, helper, now)
    .addMemo(Memo.text(LINK.memo))
    .addOperation(Operation.payment({ destination: to, asset: asset(what.coin), amount: fromUnits(units) }))
  if (closes) {
    if (!native) t.addOperation(Operation.changeTrust({ asset: asset(what.coin), limit: '0' }))
    t.addOperation(Operation.accountMerge({ destination: theirs ? what.owner : to }))
  }
  const built = t.build()
  built.sign(key)
  return { t: built, last: now.block + HELPER.tries, units }
}
