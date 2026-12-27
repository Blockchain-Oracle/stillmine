/**
 * Contracts fall asleep when nobody has paid for their place in a while. A call prepared now wakes what it needs by
 * itself. One signed months ago can't: it fails, and is used up. So whatever it touches is woken first.
 */
import {
  Account,
  type Keypair,
  Operation,
  SorobanDataBuilder,
  type Transaction,
  TransactionBuilder,
  xdr,
} from '@stellar/stellar-sdk'
import { GUARD_CODES } from '../config/index.ts'
import { asset, coinContract } from './coin.ts'
import { ledgerKey, readGuard, type Stellar } from './stellar.ts'
import { fromHex } from './value.ts'

/** About an hour. Anything ending sooner is kept alive first. */
const SOON = 720
/** 60 days more. */
const LONGER = 1_036_800
/** 180 days, the most Stellar takes. For what every wallet shares: this is how long it works with nobody there. */
export const LONGEST = 3_110_399

export interface Rest {
  asleep: xdr.LedgerKey[]
  tired: xdr.LedgerKey[]
}

/** What a signed transaction will touch that can fall asleep. */
export function touches(t: Transaction): xdr.LedgerKey[] {
  const { ext } = (t.toEnvelope().value as { tx: xdr.Transaction }).tx
  if (ext.type !== 'sorobanData') return []
  const { readOnly, readWrite } = ext.value.resources.footprint
  return [...readOnly, ...readWrite].filter(canSleep)
}

/** Contracts and what they keep. Permissions can't: they just end. */
export const canSleep = (k: xdr.LedgerKey) =>
  k.type === 'contractCode' ||
  (k.type === 'contractData' && k.value.durability === xdr.ContractDataDurability.persistent)

/** `soon`: how many blocks before its end something counts as tired. */
export async function rest(stellar: Stellar, keys: xdr.LedgerKey[], soon = SOON): Promise<Rest> {
  const { entries, latestLedger } = await stellar.ask((s) => s.getLedgerEntries(...keys))
  // A sleeping entry says it lives until block 0.
  const pick = (is: (until: number) => boolean) =>
    entries.filter((e) => is(e.liveUntilLedgerSeq ?? 0)).map((e) => e.key)
  return {
    asleep: pick((u) => u <= latestLedger),
    tired: pick((u) => u > latestLedger && u < latestLedger + soon),
  }
}

export const codeKey = (hash: string) =>
  xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({ hash: fromHex(hash) }))

/** Whether this code has to be woken before anything can use it. */
export const sleeps = async (stellar: Stellar, code: string) =>
  (await rest(stellar, [codeKey(code)])).asleep.length > 0

/**
 * What every wallet leans on: the factory, its code and the guard's. Waking the guard's code costs more than a waiting
 * renewal may spend, about 23 XLM on the real network, so nobody but us should ever have to.
 */
export async function shared(stellar: Stellar): Promise<xdr.LedgerKey[]> {
  const { factory } = stellar.network
  const self = ledgerKey(factory, xdr.ScVal.scvLedgerKeyContractInstance(), 'persistent')
  const code = (await readGuard(stellar, factory))?.code
  return [self, ...[...(code ? [code] : []), ...GUARD_CODES].map(codeKey)]
}

/** Anyone may do either of these for any contract. */
export const wake = (stellar: Stellar, payer: Keypair, number: bigint, keys: xdr.LedgerKey[]) =>
  build(stellar, payer, number, new SorobanDataBuilder().setReadWrite(keys), Operation.restoreFootprint({}))
export const keepAwake = (
  stellar: Stellar,
  payer: Keypair,
  number: bigint,
  keys: xdr.LedgerKey[],
  extendTo = LONGER,
) =>
  build(
    stellar,
    payer,
    number,
    new SorobanDataBuilder().setReadOnly(keys),
    Operation.extendFootprintTtl({ extendTo }),
  )

/** Gives a coin its contract. Anyone may, once. */
export const makeContract = (stellar: Stellar, payer: Keypair, number: bigint, coin: string) =>
  build(stellar, payer, number, undefined, Operation.createStellarAssetContract({ asset: asset(coin) }))

export const contractKey = (coin: string, passphrase: string) =>
  ledgerKey(coinContract(coin, passphrase), xdr.ScVal.scvLedgerKeyContractInstance(), 'persistent')

async function build(
  stellar: Stellar,
  payer: Keypair,
  number: bigint,
  data: SorobanDataBuilder | undefined,
  operation: xdr.Operation,
): Promise<Transaction> {
  const draft = new TransactionBuilder(new Account(payer.publicKey(), (number - 1n).toString()), {
    fee: '100000',
    networkPassphrase: stellar.network.passphrase,
  })
    .addOperation(operation)
    .setTimeout(120)
  if (data) draft.setSorobanData(data.build())
  const t = await stellar.ask((s) => s.prepareTransaction(draft.build()))
  t.sign(payer)
  return t as Transaction
}
