/**
 * What Circle says about dollars on their way between two networks: what it costs, how far one is, and the words that
 * bring it to its end. It's their dollar, so there's nobody better to ask. Loads no library, and answers any browser.
 */
import { bytesOf, isAddress } from '../address.ts'
import { BRIDGE, type NetworkId, OTHERS, type OtherId, otherBy, TIME } from '../config/index.ts'
import { ACROSS, CIRCLE, placeAt } from '../config/others.ts'
import type { Out } from '../flow/action.ts'
import { coinAt, landsAt, outOf, takesAt } from './address.ts'
import { carriedTo, inHex } from './letters.ts'

/** Circle counts dollars to six places, and Stellar to seven. */
export const toStellar = (circle: bigint) => circle * 10n
export const toCircle = (units: bigint) => units / 10n
/** What can go across: the seventh place would stay behind. */
export const whole = (units: bigint) => units - (units % 10n)

async function ask(
  network: NetworkId,
  path: string,
  signal?: AbortSignal,
  method = 'GET',
): Promise<Response> {
  const late = AbortSignal.timeout(TIME.request)
  return fetch(`${CIRCLE[network].says}${path}`, {
    ...{ method, credentials: 'omit', referrerPolicy: 'no-referrer' },
    signal: signal ? AbortSignal.any([signal, late]) : late,
  })
}
const QUICK = 1_000
const SURE = 2_000

interface Fee {
  finalityThreshold: number
  /** Hundredths of a percent. */
  minimumFee: number
  forwardFee?: { med: number }
}
async function fees(network: NetworkId, way: string, signal?: AbortSignal): Promise<Fee[]> {
  const r = await ask(network, `/v2/burn/USDC/fees/${way}`, signal)
  if (!r.ok) throw new Error(`Circle's fees: ${r.status}`)
  return r.json() as Promise<Fee[]>
}

/**
 * What it costs to have dollars handed over on another network, in Stellar's smallest units. Circle takes exactly this,
 * so what arrives is known before anything leaves.
 */
export async function feeTo(
  network: NetworkId,
  to: OtherId,
  /** Their account for dollars has to be opened on the way. Only Solana has such a thing. */
  opens?: boolean,
  signal?: AbortSignal,
): Promise<bigint> {
  const way = `${BRIDGE[network].number}/${OTHERS[to].number}?forward=true`
  const all = await fees(network, `${way}${opens ? '&includeRecipientSetup=true' : ''}`, signal)
  const fee = all.find((f) => f.finalityThreshold === SURE)?.forwardFee?.med
  if (!fee || !Number.isSafeInteger(fee) || fee <= 0) throw new Error('Circle named no fee')
  return toStellar(BigInt(fee))
}

/** How some dollars come in. All of it in Circle's units. */
export interface WayIn {
  /** Vouched for within seconds. Otherwise it waits until their network can't change its mind any more. */
  quick: boolean
  /** What it costs today, and the most they say yes to: a little over it, because it can go up while they read. */
  fee: bigint
  most: bigint
}
/** A part of the money, given in hundredths of a percent that can have places of their own. Never less than it is. */
export const partOf = (units: bigint, part: number) => {
  const fine = BigInt(Math.ceil(part * 1_000))
  return (units * fine + 9_999_999n) / 10_000_000n
}
export async function wayIn(
  network: NetworkId,
  from: OtherId,
  units: bigint,
  signal?: AbortSignal,
): Promise<WayIn> {
  const slow = { quick: false, fee: 0n, most: 0n }
  // On Solana the free one takes 17 seconds, so there's nothing to pay for either.
  if (from === 'solana' || !placeAt(network, from).quick) return slow
  const [all, left] = await Promise.all([
    fees(network, `${OTHERS[from].number}/${BRIDGE[network].number}`, signal),
    ask(network, '/v2/fastBurn/USDC/allowance', signal).then(
      (r) => r.json() as Promise<{ allowance?: number }>,
    ),
  ])
  const part = all.find((f) => f.finalityThreshold === QUICK)?.minimumFee
  // They only vouch early for so much at once, everyone's together.
  if (part === undefined || !(part >= 0) || Number(left.allowance ?? 0) * 1e6 < Number(units)) return slow
  const fee = partOf(units, part)
  return { quick: true, fee, most: fee + (fee * ACROSS.spare + 99n) / 100n }
}
/** The word for it in Circle's own contract. */
export const surely = (way: Pick<WayIn, 'quick'>) => (way.quick ? QUICK : SURE)

/** How long it takes, in seconds: from there to here, and the other way. The numbers are Circle's own. */
export const lasts = (from: OtherId, quick: boolean): number => (quick || SOON.includes(from) ? 30 : 19 * 60)
/** The ones that never change their mind for longer than that. */
const SOON: readonly OtherId[] = ['avalanche', 'polygon', 'arc', 'solana']

export interface Passed {
  /** Circle vouches for it. Until then there's nothing in `message`. */
  ready: boolean
  message?: string
  attestation?: string
  /** Its number, for a new word when the first one is too old. */
  nonce?: string
  /** It was to be quick, and it won't be. */
  delayed?: true
  /** Handed over on the other network: its record there. `sure`: Circle saw it land. */
  there?: { hash: string; sure: boolean }
}
interface Said {
  message?: string
  attestation?: string | null
  eventNonce?: string
  status?: string
  delayReason?: string | null
  forwardState?: string
  forwardTxHash?: string
  destinationMintTxHash?: string
}
const bytes = (text?: string | null): text is string => !!text && /^0x([0-9a-f]{2})+$/i.test(text)

/** Where Circle's words about one transaction are, for anyone who wants to bring it to its end by hand. */
export const saidAbout = (network: NetworkId, from: OtherId | 'stellar', hash: string) =>
  `${CIRCLE[network].says}/v2/messages/${from === 'stellar' ? BRIDGE[network].number : OTHERS[from].number}?transactionHash=${hash}`

/** Everything that left in one transaction. Nothing: Circle hasn't seen it, or not yet. */
export async function passed(
  network: NetworkId,
  from: OtherId | 'stellar',
  hash: string,
  signal?: AbortSignal,
): Promise<Passed[] | undefined> {
  const { pathname, search } = new URL(saidAbout(network, from, hash))
  const r = await ask(network, `${pathname}${search}`, signal)
  if (r.status === 404) return undefined
  if (!r.ok) throw new Error(`Circle's answer: ${r.status}`)
  const { messages = [] } = (await r.json()) as { messages?: Said[] }
  return messages.map((m) => {
    const ready = m.status === 'complete' && bytes(m.message) && bytes(m.attestation)
    const there = m.destinationMintTxHash ?? m.forwardTxHash
    return {
      ready,
      ...(ready && { message: m.message, attestation: m.attestation as string }),
      ...(m.eventNonce && { nonce: m.eventNonce }),
      ...(m.delayReason && { delayed: true as const }),
      ...(there && { there: { hash: there, sure: !!m.destinationMintTxHash } }),
    }
  })
}

/** Their word for a quick one is good for a day. This asks for a new one, which then comes with the next answer. */
export const again = async (network: NetworkId, nonce: string) =>
  (await ask(network, `/v2/reattest/${nonce}`, undefined, 'POST')).ok

/** What the vouched-for words really say. */
export interface Dollars {
  /** Nothing, for a network we don't know. */
  from?: OtherId
  /** Who sent it there. */
  by: string
  /** In Circle's units: what left, and what Circle kept of it. */
  units: bigint
  fee: bigint
  /** Whose it is on Stellar. Nothing, when it isn't meant for Stellar the way we send it. */
  to?: string
  /** Circle was asked to vouch for it early. */
  quick: boolean
}

/** Where things stand in Circle's own words, in bytes. What was asked for begins after 148 of them. */
const HEAD = 148
/**
 * Reads the words themselves, never Circle's reading of them. The address on Stellar stands behind the rest, as text:
 * it's who the bridge will pay, whatever anyone says.
 */
function reading(message: string) {
  if (!bytes(message)) return undefined
  const all = message.slice(2).toLowerCase()
  const at = (from: number, length: number) => all.slice(from * 2, (from + length) * 2)
  const number = (from: number, length: number) => BigInt(`0x${at(from, length) || '0'}`)
  return all.length < (HEAD + 228) * 2 || number(0, 4) !== 1n
    ? undefined
    : { at, number, long: all.length / 2 - HEAD - 228 }
}
export function dollarsIn(network: NetworkId, message: string): Dollars | undefined {
  const words = reading(message)
  if (!words) return undefined
  const { at, number } = words
  const long = Number(number(HEAD + 228 + 28, 4))
  const to = String.fromCharCode(
    ...(at(HEAD + 228 + 32, long).match(/../g) ?? []).map((b) => Number.parseInt(b, 16)),
  )
  const from = otherBy(Number(number(4, 4)))
  // Anyone can have Circle vouch for words of their own, with anybody's address in them. These are only somebody's
  // dollars when Circle's own program took them, and when nobody but the bridge on Stellar can hand them on.
  const gives = inHex(bytesOf(BRIDGE[network].gives))
  const mine =
    number(8, 4) === BigInt(BRIDGE[network].number) &&
    from !== undefined &&
    at(44, 32) === takesAt(network, from) &&
    at(HEAD + 4, 32) === coinAt(network, from) &&
    at(HEAD + 36, 32) === gives &&
    at(108, 32) === gives &&
    isAddress(to) &&
    `0x${at(HEAD + 228, words.long)}` === meantFor(to)
  return {
    ...(from && { from }),
    by: outOf(from ?? 'ethereum', at(HEAD + 100, 32)),
    quick: number(140, 4) <= BigInt(QUICK),
    units: number(HEAD + 68, 32),
    fee: number(HEAD + 164, 32),
    ...(mine && { to }),
  }
}

/** What goes with the dollars, so the bridge on Stellar hands them on: whose they are. */
export const meantFor = (owner: string): `0x${string}` =>
  `0x${'0'.repeat(56)}${owner.length.toString(16).padStart(8, '0')}${Array.from(owner, (c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join('')}`

/** Whether Circle's words are about these very dollars, and no others that somebody points at. */
export function isAbout(
  network: NetworkId,
  message: string,
  w: Pick<Out, 'amount' | 'there' | 'to'>,
): boolean {
  const words = reading(message)
  return (
    !!words &&
    words.number(8, 4) === BigInt(OTHERS[w.there].number) &&
    words.at(HEAD + 36, 32) === landsAt(network, w.there, w.to) &&
    words.number(HEAD + 68, 32) === toCircle(BigInt(w.amount))
  )
}
/** What a guard here sent somewhere else, in Circle's own words. Nothing, when it's from anyone but this guard. */
export function sentBy(
  network: NetworkId,
  message: string,
  guard: string,
): Pick<Out, 'amount' | 'fee' | 'there' | 'to' | 'opens'> | undefined {
  const words = reading(message)
  const there = words && otherBy(Number(words.number(8, 4)))
  if (!there || words.at(HEAD + 100, 32) !== inHex(bytesOf(guard))) return undefined
  const lands = words.at(HEAD + 36, 32)
  const whose =
    there === 'solana' ? carriedTo(words.at(HEAD + 228, message.length)) : { to: outOf(there, lands) }
  if (!whose || landsAt(network, there, whose.to) !== lands) return undefined
  return {
    ...{ there, ...whose },
    ...{
      amount: `${toStellar(words.number(HEAD + 68, 32))}`,
      fee: `${toStellar(words.number(HEAD + 132, 32))}`,
    },
  }
}
/** Its record on the other network, once dollars that left Stellar are there. Nothing, while they're on their way. */
export async function isThere(
  network: NetworkId,
  hash: string,
  w: Pick<Out, 'amount' | 'there' | 'to'>,
  signal?: AbortSignal,
): Promise<string | undefined> {
  const all = (await passed(network, 'stellar', hash, signal)) ?? []
  return all.find((m) => m.there?.sure && m.message && isAbout(network, m.message, w))?.there?.hash
}
/**
 * The same, for a number that was used for two tries. The first one can be the one that happened, though our server said
 * it never sent it. Then these are the dollars that left, and not the ones on the page.
 */
export async function landed(network: NetworkId, hash: string, guard: string) {
  for (const { there, message } of (await passed(network, 'stellar', hash)) ?? []) {
    const was = there?.sure && message ? sentBy(network, message, guard) : undefined
    if (there && was) return { there: there.hash, was }
  }
  return undefined
}
