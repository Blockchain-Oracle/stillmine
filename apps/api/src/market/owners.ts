/** What each of the biggest holders has right now, and what kind of holder it is. Asked of Stellar, two hundred at once. */
import { Address, Asset, Keypair, type rpc, StrKey, scValToNative, xdr } from '@stellar/stellar-sdk'
import { NETWORKS } from '@stillmine/core/config'
import type { HolderKind } from '@stillmine/core/market/facts'

const MOST = 200

export interface Owned {
  who: string
  units: bigint
  kind: HolderKind
  /** The program a contract runs, by its fingerprint. */
  runs?: string
}

/**
 * Whose program a contract runs, by the first letters of its fingerprint. Read on 30 December 2026 from what each one says
 * about itself: the pools Aquarius lists, and the source the others name in their own code.
 */
const RUNS: Record<string, [kind: HolderKind, name: string]> = {
  ba2e2579b70bb3bf: ['pool', 'Aquarius'],
  '616d95d8dd8ffde2': ['pool', 'Aquarius'],
  ea1bcc8e68fded88: ['pool', 'Aquarius'],
  '18051456816b66f1': ['pool', 'Soroswap'],
  a14b7606884d4a49: ['pool', 'Curve'],
  d735c3395f595101: ['pool', 'Comet'],
  a41fc53d6753b6c0: ['contract', 'Blend'],
  c1f4502a757e25c6: ['contract', 'Blend'],
  '3bd05dfa2bf65299': ['contract', 'Upshift'],
  f60d33ec57eecee0: ['contract', 'Reflector'],
}
export const programOf = (runs: string | undefined) => (runs ? RUNS[runs.slice(0, 16)] : undefined)

const assetOf = (id: string) => {
  const [code, issuer] = id.split(':')
  return id === 'native' ? Asset.native() : new Asset(code as string, issuer)
}
const accountId = (who: string) => Keypair.fromPublicKey(who).xdrPublicKey()
const accountKey = (who: string) =>
  xdr.LedgerKey.account(new xdr.LedgerKeyAccount({ accountId: accountId(who) }))
const ledgerKey = (contract: string, key: xdr.ScVal) =>
  xdr.LedgerKey.contractData(
    new xdr.LedgerKeyContractData({
      contract: new Address(contract).toScAddress(),
      key,
      durability: xdr.ContractDataDurability.persistent,
    }),
  )
const lineKey = (who: string, asset: Asset) =>
  xdr.LedgerKey.trustline(
    new xdr.LedgerKeyTrustLine({ accountId: accountId(who), asset: asset.toTrustLineXdrObject() }),
  )

/** Whatever isn't on Stellar any more has nothing, and is left out. */
export async function ownersOf(node: rpc.Server, coin: string, all: readonly string[]): Promise<Owned[]> {
  const asset = assetOf(coin)
  const contract = asset.contractId(NETWORKS.mainnet.passphrase)
  const balance = (who: string) =>
    ledgerKey(contract, xdr.ScVal.scvVec([xdr.ScVal.scvSymbol('Balance'), new Address(who).toScVal()]))
  const asked = all.flatMap((who): [who: string, key: xdr.LedgerKey][] =>
    StrKey.isValidContract(who)
      ? [
          [who, balance(who)],
          [who, ledgerKey(who, xdr.ScVal.scvLedgerKeyContractInstance())],
        ]
      : [
          ...(asset.isNative() ? [] : [[who, lineKey(who, asset)] as [string, xdr.LedgerKey]]),
          [who, accountKey(who)],
        ],
  )
  const found = new Map<string, xdr.LedgerEntryData>()
  for (let i = 0; i < asked.length; i += MOST) {
    const part = asked.slice(i, i + MOST)
    const { entries } = await node.getLedgerEntries(...part.map(([, key]) => key))
    for (const e of entries) found.set(e.key.toXdr('base64'), e.val)
  }
  const said = (key: xdr.LedgerKey) => found.get(key.toXdr('base64'))
  const each = new Map<string, Partial<Owned>>()
  for (const [who, key] of asked) {
    const val = said(key)
    if (!val) continue
    const o = each.get(who) ?? {}
    each.set(who, o)
    if (val.type === 'trustline') o.units = val.value.balance
    if (val.type === 'account') {
      if (asset.isNative()) o.units = val.value.balance
      o.kind = isDead(val.value) ? 'burnt' : 'account'
    }
    if (val.type !== 'contractData') continue
    const has = val.value.val
    if (has.type !== 'scvContractInstance') o.units = BigInt(scValToNative(has).amount)
    else if (has.value.executable.type === 'contractExecutableWasm')
      o.runs = Buffer.from(has.value.executable.wasmHash.toBytes()).toString('hex')
  }
  return [...each].flatMap(([who, { units, kind, runs }]) =>
    units ? [{ who, units, kind: kind ?? 'contract', ...(runs && { runs }) }] : [],
  )
}

/** Nobody can sign for it, so what's on it stays there for good. */
const isDead = (a: xdr.AccountEntry) =>
  a.thresholds.toBytes()[0] === 0 && !a.signers.some((s) => s.weight > 0)
