/**
 * Ethereum and the networks like it: what somebody has there, the two calls that send dollars here, and the record of
 * them leaving. So little of it is needed that no library is loaded. Our server and the pages read it the same way.
 */
import { keccak_256 } from '@noble/hashes/sha3.js'
import { bytesOf, isAddress } from '../address.ts'
import { BRIDGE, type NetworkId, type OtherId, TIME } from '../config/index.ts'
import { CIRCLE, placeAt } from '../config/others.ts'
import { narrow, wide } from './address.ts'
import { meantFor, surely, type WayIn } from './circle.ts'

/** Their node answered, and it said no. */
export class NodeSaid extends Error {
  override name = 'NodeSaid'
  readonly code: number
  constructor(code: number, message: string) {
    super(message)
    this.code = code
  }
}

/** Asks one public node after another. Any of them can be busy, or gone. */
async function ask<T>(
  network: NetworkId,
  at: OtherId,
  method: string,
  params: unknown[],
  signal?: AbortSignal,
): Promise<T> {
  let last: unknown
  for (const node of placeAt(network, at).rpc) {
    try {
      const late = AbortSignal.timeout(TIME.request)
      const r = await fetch(node, {
        ...{ method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer' },
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
        signal: signal ? AbortSignal.any([signal, late]) : late,
      })
      const said = (await r.json()) as { result?: T; error?: { code: number; message: string } }
      if (said.error) throw new NodeSaid(said.error.code, said.error.message)
      if (said.result === undefined) throw new Error(`${r.status}`)
      return said.result
    } catch (e) {
      signal?.throwIfAborted()
      last = e
    }
  }
  throw last
}

const inHex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
const hashOf = (text: string) => inHex(keccak_256(new TextEncoder().encode(text)))
const n = (value: bigint | number) => value.toString(16).padStart(64, '0')
/** How these networks write a call: the first four bytes of its name's hash, then 32 bytes for each thing. */
const call = (name: string, ...words: string[]) => `0x${hashOf(name).slice(0, 8)}${words.join('')}`

/** What Circle's bridge may take from an address already, in Circle's units. */
export const allowed = (network: NetworkId, at: OtherId, who: string, signal?: AbortSignal) =>
  ask<string>(
    ...([network, at, 'eth_call'] as const),
    [
      {
        to: placeAt(network, at).usdc,
        data: call('allowance(address,address)', wide(who), wide(CIRCLE[network].takes)),
      },
      'latest',
    ],
    signal,
  ).then(BigInt)

export interface Holds {
  /** Dollars, in Circle's units. */
  units: bigint
  /** What fees are paid with, in its smallest unit: a millionth of a millionth of a millionth. */
  fuel: bigint
  /** What Circle's bridge may already take. */
  allowed: bigint
}
export async function holds(
  network: NetworkId,
  at: OtherId,
  who: string,
  signal?: AbortSignal,
): Promise<Holds> {
  const { usdc } = placeAt(network, at)
  const data = call('balanceOf(address)', wide(who))
  const [units, may, fuel] = await Promise.all([
    ask<string>(network, at, 'eth_call', [{ to: usdc, data }, 'latest'], signal),
    allowed(network, at, who, signal),
    ask<string>(network, at, 'eth_getBalance', [who, 'latest'], signal),
  ])
  return { units: BigInt(units), allowed: may, fuel: BigInt(fuel) }
}

/** What a person's own address holds when they let an app's code act for it. It's still theirs. */
const HIS = '0xef0100'
/** Whether it's an app there, and not somebody's own address. Some wallets are apps too, so it's only worth a word. */
export async function isApp(network: NetworkId, at: OtherId, who: string, signal?: AbortSignal) {
  const code = await ask<string>(network, at, 'eth_getCode', [who, 'latest'], signal)
  return code.length > 2 && !code.toLowerCase().startsWith(HIS)
}

/** What both calls use together, a good deal on the high side. */
const WORK = 300_000n
/** What the fees may come to, in the same smallest unit. Prices move while somebody reads. */
export async function feesThere(network: NetworkId, at: OtherId, signal?: AbortSignal): Promise<bigint> {
  const price = BigInt(await ask<string>(network, at, 'eth_gasPrice', [], signal))
  return (price * WORK * 3n) / 2n
}

export interface Call {
  to: `0x${string}`
  data: string
}
/** Lets Circle's bridge take exactly this much, and nothing after it. */
export const letTake = (network: NetworkId, at: OtherId, units: bigint): Call => ({
  to: placeAt(network, at).usdc,
  data: call('approve(address,uint256)', wide(CIRCLE[network].takes), n(units)),
})
/** The bridge's own contract on Stellar, which is who brings it to its end. Any other bytes here lose the money. */
const across = (network: NetworkId) => inHex(bytesOf(BRIDGE[network].gives))
/** Sends dollars to an address on Stellar. */
export function sendHere(
  network: NetworkId,
  at: OtherId,
  p: { owner: string; units: bigint; way: Pick<WayIn, 'quick' | 'most'> },
): Call {
  if (!isAddress(p.owner)) throw new Error('Not an address on Stellar')
  const words = meantFor(p.owner).slice(2)
  return {
    to: CIRCLE[network].takes,
    data: call(
      'depositForBurnWithHook(uint256,uint32,bytes32,address,bytes32,uint256,uint32,bytes)',
      ...[n(p.units), n(BRIDGE[network].number), across(network), wide(placeAt(network, at).usdc)],
      ...[across(network), n(p.way.most), n(surely(p.way))],
      // The words come last. This says where they begin, then how long they are.
      ...[n(8 * 32), n(words.length / 2), words.padEnd(Math.ceil(words.length / 64) * 64, '0')],
    ),
  }
}

/** Dollars that left there for somebody's address here. */
export interface Left {
  hash: string
  block: number
  by: `0x${string}`
  units: bigint
  /** Whose they are on Stellar. */
  to: string
  quick: boolean
}
interface Log {
  address: string
  topics: string[]
  data: string
  transactionHash: string
  blockNumber: string
}
const LEFT = `0x${hashOf('DepositForBurn(address,uint256,address,bytes32,uint32,bytes32,bytes32,uint256,uint32,bytes)')}`

/** Reads their record. Nothing for one that isn't meant for Stellar, or not the way we send it. */
export function leftIn(network: NetworkId, at: OtherId, log: Log): Left | undefined {
  const { address, topics, data } = log
  if (address.toLowerCase() !== CIRCLE[network].takes.toLowerCase() || topics[0] !== LEFT) return undefined
  const word = (i: number) => data.slice(2 + i * 64, 2 + (i + 1) * 64)
  const mine = across(network)
  if (topics[1]?.slice(2) !== wide(placeAt(network, at).usdc)) return undefined
  if (word(1) !== mine || BigInt(`0x${word(2)}`) !== 27n || word(4) !== mine) return undefined
  const words = data.slice(2 + 8 * 64)
  const long = Number(`0x${words.slice(56, 64)}`)
  const to = String.fromCharCode(
    ...(words.slice(64, 64 + long * 2).match(/../g) ?? []).map((b) => Number.parseInt(b, 16)),
  )
  if (!isAddress(to) || `0x${words.slice(0, 64 + long * 2)}` !== meantFor(to)) return undefined
  return {
    ...{ hash: log.transactionHash, block: Number(log.blockNumber), to },
    ...{ by: narrow(topics[2] ?? ''), units: BigInt(`0x${word(0)}`) },
    quick: BigInt(topics[3] ?? 0) <= 1_000n,
  }
}

/** The newest block there. */
export const tip = async (network: NetworkId, at: OtherId, signal?: AbortSignal) =>
  Number(await ask<string>(network, at, 'eth_blockNumber', [], signal))

/** Public nodes answer for no more than this many blocks at once. */
export const REACH = 9_000
/** What an address sent here between two blocks. Found by who sent it, so nobody has to have told us. */
export async function leftBetween(
  network: NetworkId,
  at: OtherId,
  by: string,
  [from, to]: [number, number],
): Promise<Left[]> {
  const logs = await ask<Log[]>(network, at, 'eth_getLogs', [
    {
      address: CIRCLE[network].takes,
      topics: [LEFT, `0x${wide(placeAt(network, at).usdc)}`, `0x${wide(by)}`],
      fromBlock: `0x${from.toString(16)}`,
      toBlock: `0x${to.toString(16)}`,
    },
  ])
  return logs.flatMap((l) => leftIn(network, at, l) ?? [])
}

/** What became of a transaction there. Nothing: it isn't in a block yet. `failed`: it's in one, and did nothing. */
export async function became(
  network: NetworkId,
  at: OtherId,
  hash: string,
  signal?: AbortSignal,
): Promise<{ failed: boolean; left: Left[] } | undefined> {
  type Receipt = { status: string; logs: Log[] } | null
  const r = await ask<Receipt>(network, at, 'eth_getTransactionReceipt', [hash], signal)
  if (!r) return undefined
  return { failed: BigInt(r.status) !== 1n, left: r.logs.flatMap((l) => leftIn(network, at, l) ?? []) }
}
