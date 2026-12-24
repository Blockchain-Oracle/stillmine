/**
 * The thief. Somebody has the real old key of a Stillmine wallet and tries to use it, three ways, on the test network.
 * It asks Stellar directly, so it works with our server gone. The key stays in memory and goes nowhere.
 *
 * It only ever tries a key that's already off. A key that's on would really move the money, so before every try it
 * asks Stellar again, and each try dies by itself within half a minute.
 */
import { Account, Asset, Keypair, Operation, TransactionBuilder, type xdr } from '@stellar/stellar-sdk'
import { openedBy, type Secret } from '../bring/index.ts'
import { approval, withOldKey } from '../chain/approval.ts'
import { coinContract } from '../chain/coin.ts'
import { dryRun, Refused } from '../chain/send.ts'
import { type AccountState, block, connect, readAccount, type Stellar } from '../chain/stellar.ts'
import { address, i128 } from '../chain/value.ts'
import { NETWORKS, OURS, RESERVE, ROB_ME } from '../config/index.ts'

export const TRIES = ['send', 'switch-on', 'contract'] as const
export type Try = (typeof TRIES)[number]

export interface Tried {
  what: Try
  /** `no-answer`: Stellar was busy, or said something else. That's never shown as a refusal. */
  answer: 'refused' | 'no-answer'
  /** Stellar's own words. */
  said: string
}

export type Robbed =
  /** `xlm` and `block`: what Stellar says is still there, read after the last try. */
  | { is: 'held'; owner: string; tried: Tried[]; xlm: bigint; block: number }
  /** The key still works, so nothing was sent. */
  | { is: 'key-on'; owner: string }
  | { is: 'not-opened'; owner?: string }

const LIFE = 30
/** What Stellar says when a signature isn't good for an address: for a payment, then for a contract. */
const BAD_SIGNATURE = 'tx_bad_auth'
const NOT_ITS_SIGNER = /signer does not belong to account/i

/** Whose money, and how much of it there is right now. */
export interface There {
  owner: string
  xlm: bigint
}
/** Every answer so far, what's being tried now, and what Stellar said is there just before trying. */
export type Watching = (tried: Tried[], now: Try, there: There) => void

/** The published wallet, as Stellar has it right now. */
export const target = async (): Promise<There> => {
  const { xlm } = await readAccount(connect(NETWORKS.testnet), ROB_ME.owner)
  return { owner: ROB_ME.owner, xlm }
}

/** With whatever someone typed. Of several addresses, the one that's already switched off. */
export async function robWith(typed: Secret, watching: Watching): Promise<Robbed> {
  const all = await openedBy(NETWORKS.testnet, typed)
  try {
    const one = all.find((a) => !a.oldKey) ?? all[0]
    if (!one) return { is: 'not-opened' }
    const key = Keypair.fromRawEd25519Seed(Uint8Array.from(one.secret))
    return await rob(connect(NETWORKS.testnet), key, watching)
  } finally {
    for (const a of all) a.secret.fill(0)
  }
}

export async function rob(stellar: Stellar, key: Keypair, watching: Watching): Promise<Robbed> {
  if (stellar.network.id !== 'testnet') throw new Error('Only on the test network')
  const owner = key.publicKey()
  const tried: Tried[] = []
  const read = () =>
    readAccount(stellar, owner).catch((e) => {
      if (e?.code === 404 || /not found/i.test(String(e?.message))) return undefined
      throw e
    })
  for (const what of TRIES) {
    const account = await read()
    if (!account) return { is: 'not-opened', owner }
    if (account.oldKey > 0) return { is: 'key-on', owner }
    watching([...tried], what, { owner, xlm: account.xlm })
    tried.push({ what, ...(await attempt(stellar, key, what, account)) })
  }
  const [after, newest] = await Promise.all([read(), block(stellar)])
  return { is: 'held', owner, tried, xlm: after?.xlm ?? 0n, block: newest }
}

async function attempt(stellar: Stellar, key: Keypair, what: Try, account: AccountState) {
  if (what === 'contract') return throughContract(stellar, key)
  // Everything the address could spend, sent to an address of ours. Or the key, turned back on.
  const all = account.xlm - RESERVE.each * BigInt(2 + account.signers.length) - RESERVE.change
  const amount = decimal(all > 0n ? all : 1n)
  return send(
    stellar,
    key,
    account,
    what === 'send'
      ? Operation.payment({ destination: OURS[0] as string, asset: Asset.native(), amount })
      : Operation.setOptions({ masterWeight: 255 }),
  )
}

async function send(stellar: Stellar, key: Keypair, account: AccountState, operation: xdr.Operation) {
  const t = new TransactionBuilder(new Account(key.publicKey(), account.sequence.toString()), {
    fee: '10000',
    networkPassphrase: stellar.network.passphrase,
  })
    .addOperation(operation)
    .setTimeout(LIFE)
    .build()
  t.sign(key)
  const a = await stellar.ask((s) => s.sendTransaction(t))
  const said = nameIn(a.errorResult?.toJson()) ?? a.status
  return { answer: said === BAD_SIGNATURE ? ('refused' as const) : ('no-answer' as const), said }
}

/** Stellar's own name for what went wrong, wherever it sits in the answer. */
function nameIn(answer: unknown): string | undefined {
  return /"(tx_[a-z_]+)"/.exec(JSON.stringify(answer ?? ''))?.[1]
}

/** The same signature, handed to the coin's own contract instead. A dry run is enough: it checks signatures for real. */
async function throughContract(stellar: Stellar, key: Keypair) {
  const owner = key.publicKey()
  const tree = {
    contract: coinContract('native', stellar.network.passphrase),
    function: 'transfer',
    args: [address(owner), address(OURS[0] as string), i128(1n)],
    inside: [],
  }
  const until = (await block(stellar)) + LIFE / 5
  const yes = withOldKey(approval(owner, tree, until), key, stellar.network.passphrase)
  try {
    await dryRun(stellar, OURS[0] as string, tree, [yes])
    return { answer: 'no-answer' as const, said: 'Nothing was refused' }
  } catch (e) {
    if (!(e instanceof Refused)) throw e
    const why = e.said.find((s) => NOT_ITS_SIGNER.test(s))
    return {
      answer: why ? ('refused' as const) : ('no-answer' as const),
      said: why ?? e.said[0] ?? e.message,
    }
  }
}

const decimal = (units: bigint) => `${units / 10_000_000n}.${String(units % 10_000_000n).padStart(7, '0')}`
