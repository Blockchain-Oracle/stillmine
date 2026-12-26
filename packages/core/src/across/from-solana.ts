/**
 * Solana's side: what somebody has there, the one paper that sends dollars here, and the record of them leaving. Every
 * sending makes a small account of its own there, with Circle's words in it. We call its address the mark. It's known
 * before anybody is asked, so our server finds the dollars by it, whatever a wallet or a page tells us.
 */
import { bytesOf, isAddress } from '../address.ts'
import { BRIDGE, type NetworkId } from '../config/index.ts'
import { SOLANA } from '../config/others.ts'
import { ask, NodeSaid } from './ask.ts'
import { dollarsIn, meantFor, surely, type WayIn } from './circle.ts'
import { fromHex, fromLetters, inHex, inLetters } from './letters.ts'
import type { Holds } from './other.ts'
import { accountFor, COINS, COINS_TOO, hasKey, MONEY, ofProgram, PLAIN, WORDS } from './solana.ts'
import type { Who } from './who.ts'

const node = <T>(network: NetworkId, method: string, params: unknown[], signal?: AbortSignal) =>
  ask<T>(SOLANA[network].rpc, method, params, signal)
/** Most of its validators have agreed on it by then, within a second or so. */
const AGREED = { commitment: 'confirmed' }

interface Account {
  owner: string
  executable: boolean
  lamports: number
  data: [string, 'base64']
}
const raw = (a: Account) => Uint8Array.from(atob(a.data[0]), (c) => c.charCodeAt(0))
export const in64 = (b: Uint8Array) => btoa(String.fromCharCode(...b))
/** `since`: one that hasn't come that far yet has to say so, instead of telling us how it was before. */
async function accountsAt(network: NetworkId, all: string[], signal?: AbortSignal, since?: number) {
  const params = [all, { encoding: 'base64', ...AGREED, ...(since && { minContextSlot: since }) }]
  type Answer = { context: { slot: number }; value: (Account | null)[] }
  return node<Answer>(network, 'getMultipleAccounts', params, signal)
}
const accounts = async (network: NetworkId, all: string[], signal?: AbortSignal) =>
  (await accountsAt(network, all, signal)).value
/** The number that starts at a place, its smallest byte first. */
const number = (b: Uint8Array, at: number, size: number) =>
  b.slice(at, at + size).reduceRight((a, x) => a * 256n + BigInt(x), 0n)

/** What's in an account for coins: whose it is, how much, and whether it may move. */
function coinsIn(a: Account | null | undefined) {
  if (a?.owner !== COINS) return undefined
  const b = raw(a)
  if (b.length !== 165) return undefined
  return { who: inLetters(b.slice(32, 64)), units: number(b, 64, 8), open: b[108] === 1 }
}
/** An address, and its account for dollars. */
async function both(network: NetworkId, who: string, signal?: AbortSignal) {
  const mine = inLetters(accountFor(who, SOLANA[network].usdc))
  const [it, dollars] = await accounts(network, [who, mine], signal)
  return { it, dollars, coins: coinsIn(dollars) }
}

/** Dollars, in Circle's units, and SOL in billionths. One yes is all it takes there, so nothing has to be let first. */
export async function holdsThere(network: NetworkId, who: string, signal?: AbortSignal): Promise<Holds> {
  const { it, coins } = await both(network, who, signal)
  const units = coins?.who === who && coins.open ? coins.units : 0n
  return { units, allowed: units, fuel: BigInt(it?.lamports ?? 0) }
}

/**
 * Who an address there is. A letter that's wrong can't be told from the address itself, so it's worth a word when
 * nobody has used it yet.
 */
export async function whose(network: NetworkId, who: string, signal?: AbortSignal): Promise<Who> {
  const bytes = fromLetters(who)
  if (!bytes) return { is: 'not-one' }
  const { it, dollars, coins } = await both(network, who, signal)
  // An account for coins, a coin or a program: dollars sent there would be out of everyone's reach.
  if (it && (it.executable || it.owner === COINS || it.owner === COINS_TOO)) return { is: 'not-one' }
  // Its account for dollars can have been given away, or been closed off by Circle.
  if (dollars && (coins?.who !== who || !coins.open)) return { is: 'shut' }
  // Half of all wrong letters give an address that no key can sign for. Without anything there, that's no app.
  const app = !hasKey(bytes) || (!!it && it.owner !== PLAIN)
  return { is: !it && !dollars ? 'new' : app ? 'app' : 'person', ...(!dollars && { opens: true }) }
}

const least = (value: bigint | number, size: number) =>
  Array.from({ length: size }, (_, i) => Number((BigInt(value) >> BigInt(8 * i)) & 255n))
/** How a length is written there: seven bits at a time, the smallest first. */
const long = (n: number): number[] => (n < 128 ? [n] : [(n & 127) | 128, ...long(n >> 7)])

/** What one of these uses there is 45,000. It names a price for that too, so it isn't left lying on a busy day. */
const PRICES = 'ComputeBudget111111111111111111111111111111'
const WORK = 80_000
const PRICE = 100_000
/**
 * What one costs in SOL, in billionths, a good deal on the high side. Most of it is room for the small account it makes,
 * and an address may never be left with less than room for itself.
 */
export const COSTS = 3_000_000n

export interface Paper {
  by: string
  mark: string
  /** Whose the dollars are on Stellar. */
  owner: string
  units: bigint
  way: Pick<WayIn, 'quick' | 'most'>
  /** The newest block there. The paper is good for 150 more: about half a minute. */
  after: string
}
/** What its owner is asked to sign: dollars to an address on Stellar, and nothing beside them. The mark signs it too. */
export function paper(network: NetworkId, p: Paper): Uint8Array {
  const { by, mark, owner, units, way } = p
  if (!isAddress(owner)) throw new Error('Not an address on Stellar')
  const { usdc } = SOLANA[network]
  const [me, coin, after] = [by, usdc, p.after].map((a) => fromLetters(a))
  if (!me || !coin || !after) throw new Error('Not an address on Solana')
  const of = (program: string, ...parts: (Uint8Array | string)[]) => inLetters(ofProgram(program, ...parts))
  // In the order Circle's program reads them: the address, whether it signs, and whether it changes.
  const used: [string, boolean, boolean][] = [
    [by, true, true],
    [by, true, true],
    [of(MONEY, 'sender_authority'), false, false],
    [inLetters(accountFor(by, usdc)), false, true],
    [of(MONEY, 'denylist_account', me), false, false],
    [of(WORDS, 'message_transmitter'), false, true],
    [of(MONEY, 'token_messenger'), false, false],
    [of(MONEY, 'remote_token_messenger', `${BRIDGE[network].number}`), false, false],
    [of(MONEY, 'token_minter'), false, false],
    [of(MONEY, 'local_token', coin), false, true],
    [usdc, false, true],
    [mark, true, true],
    ...[WORDS, MONEY, COINS, PLAIN].map((a): [string, boolean, boolean] => [a, false, false]),
    [of(MONEY, '__event_authority'), false, false],
    [MONEY, false, false],
    [of(WORDS, '__event_authority'), false, false],
    [WORDS, false, false],
  ]
  // The bridge's own contract on Stellar brings it to its end. Any other bytes here lose the money.
  const gives = bytesOf(BRIDGE[network].gives)
  const words = fromHex(meantFor(owner).slice(2))
  const asked = [
    ...[111, 245, 62, 131, 204, 108, 223, 155],
    ...[...least(units, 8), ...least(BRIDGE[network].number, 4), ...gives, ...gives],
    ...[...least(way.most, 8), ...least(surely(way), 4), ...least(words.length, 4), ...words],
  ]
  // Everything it touches is listed once: who signs comes first, and what doesn't change comes last.
  const each: typeof used = [...used, [PRICES, false, false]]
  const all = [...new Set(each.map(([a]) => a))]
    .map((a) => ({
      a,
      signs: each.some(([b, signs]) => a === b && signs),
      changes: each.some(([b, , changes]) => a === b && changes),
    }))
    .sort((x, y) => Number(y.signs) - Number(x.signs) || Number(y.changes) - Number(x.changes))
  const at = (a: string) => all.findIndex((x) => x.a === a)
  const many = (test: (x: (typeof all)[number]) => boolean) => all.filter(test).length
  const price = (is: number[]) => [at(PRICES), 0, is.length, ...is]
  return Uint8Array.from([
    // The first says that it's the newer kind of paper.
    ...[128, many((x) => x.signs), many((x) => x.signs && !x.changes), many((x) => !x.signs && !x.changes)],
    ...[...long(all.length), ...all.flatMap((x) => [...(fromLetters(x.a) ?? [])]), ...after],
    ...[3, ...price([2, ...least(WORK, 4)]), ...price([3, ...least(PRICE, 8)])],
    ...[at(MONEY), ...long(used.length), ...used.map(([a]) => at(a))],
    ...[...long(asked.length), ...asked, 0],
  ])
}
/** The paper with room for two names on it, and nobody's there yet. */
export const unsigned = (words: Uint8Array) => Uint8Array.from([2, ...new Uint8Array(128), ...words])

/** A signed paper, taken apart. Wallets may add to one before they sign it, so it's read again and never assumed. */
export function readPaper(whole: Uint8Array) {
  const names = whole[0] ?? 0
  const words = whole.slice(1 + names * 64)
  const from = (words[0] ?? 0) & 128 ? 1 : 0
  const signs = words[from] ?? 0
  let at = from + 3
  // Nobody touches more than 16,000 addresses at once.
  const [low = 0, high = 0] = [words[at], words[at + 1]]
  const count = low < 128 ? low : (low & 127) | (high << 7)
  at += low < 128 ? 1 : 2
  if (names !== signs || count < signs || words.length < at + count * 32) return undefined
  const who = Array.from({ length: signs }, (_, i) => inLetters(words.slice(at + i * 32, at + (i + 1) * 32)))
  at += count * 32
  return {
    words,
    who,
    after: inLetters(words.slice(at, at + 32)),
    name: (i: number) => whole.slice(1 + i * 64, 1 + (i + 1) * 64),
    /** The same one, with another name on it. */
    with: (i: number, name: Uint8Array) => {
      const next = whole.slice()
      next.set(name, 1 + i * 64)
      return next
    },
  }
}

/** The newest block, and the last one that a paper written after it can still be in. */
export async function newest(network: NetworkId, signal?: AbortSignal) {
  type Newest = { value: { blockhash: string; lastValidBlockHeight: number } }
  const { value } = await node<Newest>(network, 'getLatestBlockhash', [AGREED], signal)
  return { after: value.blockhash, until: value.lastValidBlockHeight }
}
/** How far it is, counted both ways: in blocks, which end a paper, and in slots, which every answer comes with. */
export async function clock(network: NetworkId, signal?: AbortSignal) {
  type Epoch = { absoluteSlot: number; blockHeight: number }
  const now = await node<Epoch>(network, 'getEpochInfo', [AGREED], signal)
  return { slot: now.absoluteSlot, height: now.blockHeight }
}

/** Tries it out there, with nobody's name on it. What speaks against it, or nothing. */
export async function against(network: NetworkId, words: Uint8Array, signal?: AbortSignal) {
  const how = { encoding: 'base64', sigVerify: false, replaceRecentBlockhash: true, ...AGREED }
  const params = [in64(unsigned(words)), how]
  const { value } = await node<{ value: { err: unknown } }>(network, 'simulateTransaction', params, signal)
  return value.err ? JSON.stringify(value.err) : undefined
}
/** A node tried the paper out, or read its names, and it's no good. Any other no is about the node: busy, or behind. */
const NO_GOOD = [-32_002, -32_003, -32_013, -32_602]
const BEHIND = /blockhash not found/i
/**
 * Hands a signed one in. `out`: some node has it, or didn't answer and may have passed it on. `again`: they were busy,
 * or a little behind. Otherwise it's what they all say is wrong with it, and then it never left our hands.
 */
export async function handIn(network: NetworkId, whole: Uint8Array): Promise<'out' | 'again' | NodeSaid> {
  const params = [in64(whole), { encoding: 'base64', preflightCommitment: AGREED.commitment }]
  let [out, no]: [boolean, NodeSaid | undefined] = [false, undefined]
  for (const one of SOLANA[network].rpc) {
    try {
      await ask([one], 'sendTransaction', params)
      return 'out'
    } catch (e) {
      if (!(e instanceof NodeSaid)) out = true
      else if (NO_GOOD.includes(e.code) && !BEHIND.test(e.message)) no ??= e
    }
  }
  return out ? 'out' : (no ?? 'again')
}

/** Dollars that left there for somebody's address here. */
export interface LeftThere {
  by: string
  units: bigint
  to: string
  quick: boolean
}
/** Circle's words come after who paid for the account, when that was, and how long they are. */
const BEFORE = 8 + 32 + 8 + 4
/**
 * What left with each of these marks, a hundred at most. Nothing: it hasn't, or not for Stellar the way we send it.
 * `slot`: how far the node was that says so. `since`: how far it has to be.
 */
export async function lookAt(
  network: NetworkId,
  marks: string[],
  more: { signal?: AbortSignal; since?: number } = {},
): Promise<{ slot: number; left: (LeftThere | undefined)[] }> {
  const { context, value } = await accountsAt(network, marks, more.signal, more.since)
  const left = value.map((it) => {
    if (it?.owner !== WORDS) return undefined
    const b = raw(it)
    const words = b.slice(BEFORE, BEFORE + Number(number(b, BEFORE - 4, 4)))
    const { from, by = '', units = 0n, to, quick = false } = dollarsIn(network, `0x${inHex(words)}`) ?? {}
    return from === 'solana' && to ? { by, units, to, quick } : undefined
  })
  return { slot: context.slot, left }
}
export const leftWith = async (network: NetworkId, mark: string, signal?: AbortSignal) =>
  (await lookAt(network, [mark], { signal })).left[0]
/** Its record there. Nothing else ever happens to a mark, until the rent for it is taken back days later. */
export async function recordOf(network: NetworkId, mark: string, signal?: AbortSignal) {
  const params = [mark, AGREED]
  type Record = { signature: string; err: unknown }
  const all = await node<Record[]>(network, 'getSignaturesForAddress', params, signal)
  return all.findLast((s) => !s.err)?.signature
}
