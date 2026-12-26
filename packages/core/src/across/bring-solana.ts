/**
 * Dollars from a wallet on Solana to this one. Its owner signs one paper there, and we hand it in. So nothing can have
 * moved before their yes has come back to us, and "Nothing was sent" is true for longer than on the other networks.
 */
import { sha256 } from '@noble/hashes/sha2.js'
import { Keypair } from '@stellar/stellar-sdk'
import type { NetworkId } from '../config/index.ts'
import { NodeSaid } from './ask.ts'
import { type Brings, OtherError } from './bring.ts'
import {
  against,
  COSTS,
  clock,
  handIn,
  holdsThere,
  lookAt,
  newest,
  paper,
  readPaper,
  unsigned,
} from './from-solana.ts'
import { inLetters } from './letters.ts'
import { type SolWallet, saidThere } from './standard.ts'

/**
 * The key of the small account a sending makes. It comes from our number for that sending: our server can work it out
 * by itself, and a second try with the same number can't happen beside the first. It never holds anybody's money.
 */
const keyOf = (id: string) =>
  Keypair.fromRawEd25519Seed(sha256(new TextEncoder().encode(`stillmine across ${id}`)))
export const markOf = (id: string) => inLetters(keyOf(id).rawPublicKey())

const nap = (ms: number) => new Promise((next) => setTimeout(next, ms))
/** Handing it in twice changes nothing, and one node may not have passed it on. */
const EVERY = 1_000
/** A paper there is good for about half a minute. Hearing nothing for this long, only our server can still find out. */
const PATIENCE = 3 * 60_000

/**
 * Hands it in until it's in a block, or can't be in one any more. `until` is the last block it can be in. Nothing: it's
 * their wallet's own paper by now, and we don't know how long that one is good for.
 */
async function lands(network: NetworkId, whole: Uint8Array, mark: string, until?: number) {
  const began = Date.now()
  /** Some node has it, or may have. */
  let out = false
  for (;;) {
    const said = await handIn(network, whole)
    if (said === 'out') out = true
    try {
      if ((await lookAt(network, [mark])).left[0]) return
      const now = until === undefined ? undefined : await clock(network)
      if (now && until !== undefined && now.height > until) {
        // It can have been in the very last block. Whoever says it wasn't has to have come that far too.
        if ((await lookAt(network, [mark], { since: now.slot })).left[0]) return
        throw new OtherError('late')
      }
    } catch (e) {
      if (e instanceof OtherError) throw e
    }
    // It's the paper that's wrong, and they all say so. It never left our hands.
    if (said instanceof NodeSaid && !out) throw new OtherError('other', said)
    if (Date.now() - began > PATIENCE) throw new OtherError('unsure')
    await nap(EVERY)
  }
}
/** Asks for it, once. Comes back with its record there, when it's in a block. */
export async function bringFromSolana(p: Omit<Brings, 'wallet'> & { wallet: SolWallet }): Promise<string> {
  const { network, wallet, way, signal } = p
  const { by, owner, id } = p.say
  const units = BigInt(p.say.units)
  const key = keyOf(id)
  const mark = inLetters(key.rawPublicKey())
  const still = () => {
    signal?.throwIfAborted()
    if (!wallet.accounts().includes(by)) throw new OtherError('changed')
  }
  const write = (after: string) => paper(network, { by, mark, owner, units, way, after })
  p.on('moving')
  still()
  // Tried out first. Their wallet does the same, and shows a loud warning about one that wouldn't work.
  const no = await against(network, write(by), signal)
  if (no) {
    const { fuel } = await holdsThere(network, by, signal)
    throw new OtherError(fuel < COSTS ? 'fuel' : 'other', no)
  }
  const known = await p.announce({ ...p.say, quick: way.quick }).catch(() => undefined)
  if (!known?.ok) throw new OtherError(known?.reason.code === 'limit' ? 'limit' : 'server')
  // From here on there's half a minute. On a phone it only begins when their wallet is open.
  await wallet.awake?.()
  still()
  const { after, until } = await newest(network, signal)
  still()
  p.on('sending')
  const back = await wallet.sign(by, unsigned(write(after))).catch((e) => {
    throw saidThere(e)
  })
  signal?.throwIfAborted()
  p.on('signed')
  const theirs = readPaper(back)
  const [me, its] = [theirs?.who.indexOf(by) ?? -1, theirs?.who.indexOf(mark) ?? -1]
  if (!theirs || me < 0 || its < 0) throw new OtherError('other')
  const ours = theirs.after === after
  await lands(network, theirs.with(its, key.sign(theirs.words)), mark, ours ? until : undefined)
  return inLetters(theirs.name(0))
}
