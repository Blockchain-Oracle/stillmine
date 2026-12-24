/** Asking Stellar. One question, a time limit, and the next public address if the first gives no answer. */
import { Address, rpc, xdr } from '@stellar/stellar-sdk'
import { type Network, TIME } from '../config/index.ts'
import type { Tree } from './guard.ts'
import type { Safe } from './safe.ts'
import { address, choice, hex, read, struct } from './value.ts'

export type Ask = <T>(question: (server: rpc.Server) => Promise<T>) => Promise<T>

export interface Stellar {
  network: Network
  ask: Ask
}

export function connect(network: Network): Stellar {
  const servers = network.rpc.map((url) => new rpc.Server(url, { timeout: TIME.request }))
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
  /** The live safe first, then the next one if a change is under way. */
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

function readSafe(value: xdr.ScVal): Safe {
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
  signers: { kind: 'key' | 'approved' | 'other'; id: string; weight: number }[]
  /** Smallest units of XLM. */
  xlm: bigint
}

/** A normal Stellar account: who can sign for it, and its number. */
export async function readAccount(stellar: Stellar, who: string): Promise<AccountState> {
  const a = await stellar.ask((s) => s.getAccountEntry(who))
  const [old, low, medium, high] = a.thresholds.toBytes() as unknown as [number, number, number, number]
  return {
    sequence: a.seqNum,
    oldKey: old,
    thresholds: [low, medium, high],
    signers: a.signers.map(({ key: k, weight }) => ({
      kind:
        k.type === 'signerKeyTypeEd25519'
          ? 'key'
          : k.type === 'signerKeyTypePreAuthTx'
            ? 'approved'
            : 'other',
      id: 'toBytes' in k.value ? hex(k.value.toBytes()) : '',
      weight,
    })),
    xlm: a.balance,
  }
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
