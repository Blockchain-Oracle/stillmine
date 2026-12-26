/**
 * Dollars from a wallet on another network to this one. That wallet is somebody else's, with keys of its own: it's shown
 * what to send, and its owner says yes or no there. Everything it tells us is looked up on its network before it counts.
 */
import type { KinId, NetworkId } from '../config/index.ts'
import { placeAt } from '../config/others.ts'
import type { Answer } from '../server/index.ts'
import { isOther, written } from './address.ts'
import type { WayIn } from './circle.ts'
import type { Announced } from './coming.ts'
import { allowed, type Call, letTake, sendHere } from './other.ts'

/** How every wallet on these networks is spoken to (EIP-1193). */
export interface OtherWallet {
  request(p: { method: string; params?: unknown[] }): Promise<unknown>
}

/**
 * `no`: they said no there. `asking`: its window is open already. `elsewhere`: it's on another network, and stays there.
 * `gone`: the phone it's on has let go. `fuel`: nothing there to pay that network's own fee with. `limit`: our server
 * takes on no more today. `late`: their yes came when that network no longer took it. `unsure`: it was asked to send, and
 * nobody said how that went. Only its network knows then, so that's the one where "Nothing was sent" is never said.
 */
export type OtherNo =
  | 'no'
  | 'asking'
  | 'elsewhere'
  | 'changed'
  | 'gone'
  | 'fuel'
  | 'limit'
  | 'server'
  | 'slow'
  | 'late'
  | 'unsure'
  | 'other'
export class OtherError extends Error {
  override name = 'OtherError'
  readonly why: OtherNo
  constructor(why: OtherNo, cause?: unknown) {
    super(why, { cause })
    this.why = why
  }
}
/** Wallets put the number that matters in different places. */
function codes(e: unknown, deep = 0): number[] {
  if (!e || typeof e !== 'object' || deep > 3) return []
  const { code, data, cause, originalError, error } = e as Record<string, unknown>
  return [
    ...(typeof code === 'number' ? [code] : []),
    ...[data, cause, originalError, error].flatMap((x) => codes(x, deep + 1)),
  ]
}
const NO = 4_001
const ASKING = -32_002
/** It doesn't have this network yet. */
const UNKNOWN = 4_902
/** Every node says this one in the same words, and it says it before anything is sent. */
const POOR = /insufficient funds/i
export const saysIn = (e: unknown, deep = 0): string => {
  if (!e || typeof e !== 'object' || deep > 3) return ''
  const { message, data, cause, originalError, error } = e as Record<string, unknown>
  return [message, ...[data, cause, originalError, error].map((x) => saysIn(x, deep + 1))].join(' ')
}
export function said(e: unknown): OtherError {
  if (e instanceof OtherError) return e
  const all = codes(e)
  const why = all.includes(NO)
    ? 'no'
    : all.includes(ASKING)
      ? 'asking'
      : POOR.test(saysIn(e))
        ? 'fuel'
        : 'other'
  return new OtherError(why, e)
}
const ask = async <T>(w: OtherWallet, method: string, params: unknown[] = []): Promise<T> => {
  try {
    return (await w.request({ method, params })) as T
  } catch (e) {
    throw said(e)
  }
}

/** The address its owner shows us. Opens its window, unless they've said yes before. */
export async function addressIn(w: OtherWallet): Promise<`0x${string}`> {
  const [first] = await ask<string[]>(w, 'eth_requestAccounts')
  if (!first || !isOther(first)) throw new OtherError('other')
  return written(first)
}

const inHex = (n: number) => `0x${n.toString(16)}`
const isOn = async (w: OtherWallet, chain: number) => Number(await ask<string>(w, 'eth_chainId')) === chain
/** Puts it on the network the dollars are on, and tells it about that network if it has never heard of it. */
export async function moveTo(w: OtherWallet, network: NetworkId, at: KinId) {
  const { chain, called, rpc, record, fees } = placeAt(network, at)
  if (await isOn(w, chain)) return
  const move = () => ask(w, 'wallet_switchEthereumChain', [{ chainId: inHex(chain) }])
  await move().catch(async (e: OtherError) => {
    if (!codes(e.cause).includes(UNKNOWN)) throw e
    await ask(w, 'wallet_addEthereumChain', [
      {
        ...{
          chainId: inHex(chain),
          chainName: called,
          rpcUrls: rpc.slice(0, 1),
          blockExplorerUrls: [record],
        },
        nativeCurrency: { name: fees, symbol: fees, decimals: 18 },
      },
    ])
  })
  if (await isOn(w, chain)) return
  await move()
  if (!(await isOn(w, chain))) throw new OtherError('elsewhere')
}

/** Its own yes is all we need, so its fees and its numbers are left to it. */
async function sends(w: OtherWallet, by: string, call: Call): Promise<string> {
  const hash = await ask<string>(w, 'eth_sendTransaction', [
    { from: by, to: call.to, data: call.data, value: '0x0' },
  ])
  if (typeof hash !== 'string' || !/^0x[0-9a-fA-F]{64}$/.test(hash)) throw new OtherError('other')
  return hash.toLowerCase()
}

/**
 * `moving`: it's asked to go to the right network. `allowing`: asked for the first yes. `allowed`: they said it, and
 * their network hasn't taken it in yet. `sending`: asked for the second one. That one moves the money. `signed`: they've
 * said it on Solana, and we're the ones who hand it in.
 */
export type Bringing = 'moving' | 'allowing' | 'allowed' | 'sending' | 'signed'

/** Between two looks for their first yes: often in the first minute, when it's likely to come. */
const LOOK = [1_000, 4_000] as const
/** Their first yes is in a block by then, or their network is very busy. Trying again carries on from there. */
const PATIENCE = 10 * 60_000

export interface Brings {
  network: NetworkId
  wallet: OtherWallet
  say: Omit<Announced, 'quick' | 'hash'>
  way: Pick<WayIn, 'quick' | 'most'>
  /** Told right before the money can leave. Nothing is asked for unless our server will look after it. */
  announce: (p: Announced) => Promise<Answer>
  on: (step: Bringing) => void
  signal?: AbortSignal
}
/** Asks for it, one yes after another. Comes back with its record there, once they've said the last one. */
export async function bringHere(p: Brings & { from: KinId }): Promise<string> {
  const { network, wallet, way, signal, from } = p
  const { by, owner } = p.say
  const units = BigInt(p.say.units)
  const { chain } = placeAt(network, from)
  // They can put it on another network, or pick another address in it, at any time. Then what they read on our page
  // isn't what they'd send, so both are looked at right before each question.
  const ready = async () => {
    if (!(await isOn(wallet, chain))) {
      p.on('moving')
      await moveTo(wallet, network, from)
    }
    const all = await ask<string[]>(wallet, 'eth_accounts')
    if (!all.some((a) => a.toLowerCase() === by.toLowerCase())) throw new OtherError('changed')
    signal?.throwIfAborted()
  }
  p.on('moving')
  await ready()
  const may = async () => (await allowed(network, from, by, signal)) >= units
  if (!(await may())) {
    p.on('allowing')
    await sends(wallet, by, letTake(network, from, units))
    p.on('allowed')
    const began = Date.now()
    // Asked by what came of it, not by its record: a wallet can send it again under another one.
    while (!(await may().catch(() => false))) {
      signal?.throwIfAborted()
      const waited = Date.now() - began
      if (waited > PATIENCE) throw new OtherError('slow')
      await new Promise((next) => setTimeout(next, LOOK[waited < 60_000 ? 0 : 1]))
    }
  }
  signal?.throwIfAborted()
  const known = await p.announce({ ...p.say, quick: way.quick }).catch(() => undefined)
  if (!known?.ok) throw new OtherError(known?.reason.code === 'limit' ? 'limit' : 'server')
  await ready()
  p.on('sending')
  return sends(wallet, by, sendHere(network, from, { owner, units, way })).catch((e: OtherError) => {
    throw e.why === 'other' ? new OtherError('unsure', e.cause) : e
  })
}
