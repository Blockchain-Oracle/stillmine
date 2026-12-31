/** Asking Stellar. One question, a time limit, and the next public address if the first gives no answer. */

import { sha256 } from '@noble/hashes/sha2.js'
import { Address, Keypair, rpc, StrKey, xdr } from '@stellar/stellar-sdk'
import { type Network, TIME } from '../config/index.ts'
import { nameFrom } from '../keys/derive.ts'
import { hasOwnServers, reach } from '../reach.ts'
import type { Tree } from './guard.ts'
import type { Reader, Safe } from './safe.ts'
import { address, bytes, choice, fromHex, hex, read, struct } from './value.ts'

export type Ask = <T>(question: (server: rpc.Server) => Promise<T>) => Promise<T>

export interface Stellar {
  network: Network
  ask: Ask
}

export function connect(network: Network): Stellar {
  const servers = network.rpc.map((url) => {
    const server = new rpc.Server(url, {
      timeout: TIME.request,
      allowHttp: url.startsWith('http://localhost'),
    })
    const post = hasOwnServers(network.id) ? asking : server.httpClient.post.bind(server.httpClient)
    Object.assign(server.httpClient, { post: answered(post) })
    return server
  })
  let best = 0
  return {
    network,
    async ask(question) {
      let first: unknown
      for (let i = 0; i < servers.length; i++) {
        const at = (best + i) % servers.length
        try {
          const answer = await question(servers[at] as rpc.Server)
          best = at
          return answer
        } catch (e) {
          // "There's no such thing" is an answer. Anything else could be only this server's trouble.
          if ((e as { code?: number })?.code === 404) throw e
          first ??= e
        }
      }
      throw first
    },
  }
}

type Post = (url: string, body: { method?: string }, config?: object) => Promise<{ data: unknown }>
/** What a server says when too many people are asking it to try something out. It hasn't looked at the question. */
const FULL = -32004
const isFull = (data: unknown) => (data as { error?: { code?: number } } | undefined)?.error?.code === FULL
/**
 * A busy server sometimes answers with nothing at all, and Stellar's library trips over that. A question is asked once
 * more. Never a sending: it may have arrived, and a no to the second one would then look like a no to both. When its
 * queue is full it says so, and is asked again a moment later.
 */
export const answered =
  (post: Post): Post =>
  async (url, body, config) => {
    let r = await post(url, body, config)
    if (!r.data && body.method !== 'sendTransaction') r = await post(url, body, config)
    for (const wait of TIME.full) {
      if (!isFull(r.data)) break
      await new Promise((d) => setTimeout(d, wait))
      r = await post(url, body, config)
    }
    return r
  }

/** What Stellar's library sends, through whatever may reach a server that isn't one of ours. */
async function asking(url: string, body: object) {
  const r = await reach(url, {
    ...{ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) },
    signal: AbortSignal.timeout(TIME.request),
  })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return { data: await r.json().catch(() => undefined), status: r.status }
}

export const ledgerKey = (contract: string, name: xdr.ScVal, kind: 'persistent' | 'temporary') =>
  xdr.LedgerKey.contractData(
    new xdr.LedgerKeyContractData({
      contract: new Address(contract).toScAddress(),
      key: name,
      durability: xdr.ContractDataDurability[kind],
    }),
  )

export interface GuardState {
  /** Fingerprint of the code it runs. */
  code: string
  owner?: string
  /** Fingerprints, in hex. */
  keys: string[]
  /** The one that was live at the last change, then what was stored since. Only the account knows which counts. */
  safes: Safe[]
  /** The block this was read at. */
  block: number
}

/** What a guard remembers, or nothing if it was never made. */
export async function readGuard(stellar: Stellar, guard: string): Promise<GuardState | undefined> {
  const self = ledgerKey(guard, xdr.ScVal.scvLedgerKeyContractInstance(), 'persistent')
  const kept = ledgerKey(guard, choice('Safes'), 'persistent')
  const { entries, latestLedger } = await stellar.ask((s) => s.getLedgerEntries(self, kept))
  const state: GuardState = { code: '', keys: [], safes: [], block: latestLedger }
  let made = false
  for (const e of entries) {
    if (e.val.type !== 'contractData') continue
    const value = e.val.value.val
    if (value.type === 'scvContractInstance') {
      made = true
      const { executable } = value.value
      if (executable.type === 'contractExecutableWasm') state.code = hex(executable.value.toBytes())
      for (const { key: k, val } of value.value.storage ?? []) {
        const [name] = read<string[]>(k)
        if (name === 'Owner') state.owner = read<string>(val)
        if (name === 'Keys') state.keys = read<Uint8Array[]>(val).map(hex)
      }
    } else if (value.type === 'scvVec') {
      state.safes = (value.value ?? []).map(readSafe)
    }
  }
  return made ? state : undefined
}

/** What runs at a contract's address: its code's fingerprint, "coin" for Stellar's own coins, or nothing. */
export async function codeOf(stellar: Stellar, contract: string): Promise<string | undefined> {
  const self = ledgerKey(contract, xdr.ScVal.scvLedgerKeyContractInstance(), 'persistent')
  const { entries } = await stellar.ask((s) => s.getLedgerEntries(self))
  const value = entries[0]?.val.type === 'contractData' ? entries[0].val.value.val : undefined
  if (value?.type !== 'scvContractInstance') return undefined
  const { executable } = value.value
  return executable.type === 'contractExecutableWasm' ? hex(executable.value.toBytes()) : 'coin'
}

/** Every factory a wallet could have come from, today's first. */
export const factories = ({ factory, before = [] }: Network): string[] => [factory, ...before]

/** The guards a key was ever added to, from the factories' public lists. Each has to be asked if it still has the key. */
export async function readListed(stellar: Stellar, key: string): Promise<string[]> {
  const slots = factories(stellar.network).map((at) =>
    ledgerKey(at, choice('Guards', bytes(fromHex(key))), 'persistent'),
  )
  const { entries } = await stellar.ask((s) => s.getLedgerEntries(...slots))
  return entries.flatMap((e) => (e.val.type === 'contractData' ? read<string[]>(e.val.value.val) : []))
}

/**
 * The key each of these seals to, as the guard has it. Whoever answers could put its own there, so each has to fit its
 * name. Fails if one is missing or doesn't: nobody may be left out, or let in, by accident.
 */
export async function readReaders(stellar: Stellar, guard: string, names: string[]): Promise<Reader[]> {
  const slot = (name: string) => ledgerKey(guard, choice('Reader', bytes(fromHex(name))), 'persistent')
  const { entries } = await stellar.ask((s) => s.getLedgerEntries(...names.map(slot)))
  const found = new Map(
    entries.flatMap((e) => {
      if (e.val.type !== 'contractData') return []
      const [, name] = read<[string, Uint8Array]>(e.val.value.key)
      const { key, to } = read<{ key: Uint8Array; to: Uint8Array }>(e.val.value.val)
      return nameFrom(key, sha256(to)) === hex(name) ? [[hex(name), to] as const] : []
    }),
  )
  return names.map((key) => {
    const to = found.get(key)
    if (!to) throw new Error(`Nothing to seal to for ${key}`)
    return { key, to }
  })
}

export function readSafe(value: xdr.ScVal): Safe {
  if (value.type !== 'scvMap') throw new Error('Not a safe')
  const field = (name: string) => value.value?.find((e) => read<string>(e.key) === name)?.val as xdr.ScVal
  const secrets = field('secrets')
  return {
    id: hex(read<Uint8Array>(field('id'))),
    opening: read<Uint8Array>(field('opening')),
    secrets: Object.fromEntries(
      (secrets.type === 'scvMap' ? (secrets.value ?? []) : []).map((e) => [
        hex(read<Uint8Array>(e.key)),
        read<Uint8Array>(e.val),
      ]),
    ),
  }
}

export interface AccountState {
  /** The number of its last transaction. */
  sequence: bigint
  /** The old key's weight. Zero means off for good. */
  oldKey: number
  thresholds: [low: number, medium: number, high: number]
  /** `id` is hex, except for a payload, which goes by its P… name. */
  signers: { kind: 'key' | 'approved' | 'hash' | 'payload'; id: string; weight: number }[]
  /** Smallest units of XLM. */
  xlm: bigint
  /** XLM promised in offers. */
  offered: bigint
  /** What Stellar holds half an XLM for, each: papers and keys it agreed to, coins, offers. */
  things: number
}

function signer(k: xdr.SignerKey): Pick<AccountState['signers'][number], 'kind' | 'id'> {
  switch (k.type) {
    case 'signerKeyTypeEd25519':
      return { kind: 'key', id: hex(k.value.toBytes()) }
    case 'signerKeyTypePreAuthTx':
      return { kind: 'approved', id: hex(k.value.toBytes()) }
    case 'signerKeyTypeHashX':
      return { kind: 'hash', id: hex(k.value.toBytes()) }
    case 'signerKeyTypeEd25519SignedPayload':
      return { kind: 'payload', id: StrKey.encodeSignedPayload(k.value.toXdr()) }
  }
}

/** A normal Stellar account: who can sign for it, and its number. */
export async function readAccount(stellar: Stellar, who: string): Promise<AccountState> {
  const look = () => stellar.ask((s) => s.getAccountEntry(who))
  // One of their servers can be a few blocks behind, and not know a new address yet.
  const a = await look().catch(async (e) => {
    if (!/not found/i.test(String(e?.message))) throw e
    await new Promise((done) => setTimeout(done, TIME.seen))
    return look()
  })
  const [old, low, medium, high] = a.thresholds.toBytes() as unknown as [number, number, number, number]
  const promises = a.ext.type === 'v1' ? a.ext.value : undefined
  const more = promises?.ext.type === 'v2' ? promises.ext.value : undefined
  const [sponsoring, sponsored] = [more?.numSponsoring ?? 0, more?.numSponsored ?? 0]
  return {
    sequence: a.seqNum,
    oldKey: old,
    thresholds: [low, medium, high],
    signers: a.signers.map(({ key, weight }) => ({ ...signer(key), weight })),
    xlm: a.balance,
    offered: promises?.liabilities.selling ?? 0n,
    things: a.numSubEntries + sponsoring - sponsored,
  }
}

/** Whether one key can sign for it, and its number. `block`: when that was so. All of it is from one answer. */
export async function readSigner(stellar: Stellar, who: string, key: string) {
  const accountId = Keypair.fromPublicKey(who).xdrPublicKey()
  const { entries, latestLedger } = await stellar.ask((s) =>
    s.getLedgerEntries(xdr.LedgerKey.account(new xdr.LedgerKeyAccount({ accountId }))),
  )
  const val = entries[0]?.val
  if (val?.type !== 'account') throw new Error('No account')
  const { signers, seqNum } = val.value
  const on = signers.some((s) => s.weight > 0 && signer(s.key).id === key)
  return { on, sequence: seqNum, block: latestLedger }
}

/** How much of each coin the guard may move, and until which block. For coins on Stellar's own system. */
export async function readPermissions(stellar: Stellar, coins: string[], owner: string, guard: string) {
  const name = choice('Allowance', struct({ from: address(owner), spender: address(guard) }))
  const keys = coins.map((c) => ledgerKey(c, name, 'temporary'))
  const { entries } = await stellar.ask((s) => s.getLedgerEntries(...keys))
  const found = new Map(
    entries.flatMap((e) => {
      if (e.val.type !== 'contractData') return []
      const v = read<{ amount: bigint; live_until_ledger: number }>(e.val.value.val)
      const coin = Address.fromScAddress(e.val.value.contract).toString()
      return [[coin, { amount: BigInt(v.amount), until: v.live_until_ledger }] as const]
    }),
  )
  return coins.map((c) => found.get(c) ?? { amount: 0n, until: 0 })
}

/** Where Stellar notes that an approval was used. */
export const nonceKey = (by: string, nonce: bigint) =>
  ledgerKey(by, xdr.ScVal.scvLedgerKeyNonce(new xdr.ScNonceKey({ nonce })), 'temporary')

export const block = async (stellar: Stellar) => (await stellar.ask((s) => s.getLatestLedger())).sequence

export const hostFunction = (t: Tree) =>
  xdr.HostFunction.hostFunctionTypeInvokeContract(
    new xdr.InvokeContractArgs({
      contractAddress: new Address(t.contract).toScAddress(),
      functionName: t.function,
      args: t.args,
    }),
  )

/** The other way round: what a call says, for anyone who has to decide about one they were handed. */
export function readCall(f: xdr.HostFunction): Tree {
  if (f.type !== 'hostFunctionTypeInvokeContract') throw new Error('Not a call')
  const { contractAddress, functionName, args } = f.value
  return {
    contract: Address.fromScAddress(contractAddress).toString(),
    function: String(functionName),
    args: [...args],
    inside: [],
  }
}
