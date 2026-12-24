/**
 * Puts an address in order before its old key goes off: cancels open offers, takes old permissions back, picks up
 * money that waits for it, leaves trading pools, and makes the contract of any coin that never had one. Signed by the
 * old key and paid by the address itself.
 */
import {
  Account,
  type Keypair,
  LiquidityPoolAsset,
  Operation,
  TransactionBuilder,
  type xdr,
} from '@stellar/stellar-sdk'
import { asOwner } from '../chain/approval.ts'
import { asset } from '../chain/coin.ts'
import { carry, Refused, send } from '../chain/send.ts'
import { block, readAccount, type Stellar } from '../chain/stellar.ts'
import { DEAREST } from '../config/index.ts'
import { type Found, takeBack } from './look.ts'

/** What has to be done. What can't be was named before the person agreed. */
export const toClean = (f: Pick<Found, 'offers' | 'permissions' | 'coins'>) => ({
  offers: f.offers,
  permissions: f.permissions.filter((p) => !p.stays),
  bare: f.coins.filter((c) => c.bare),
})
export const isClean = (f: Found) => Object.values(toClean(f)).every((list) => !list.length)

/** Most changes one transaction can carry. */
const MOST = 100
/** For each change, and only charged when Stellar is busy. */
const FEE = '10000'
/** A pool's prices move while we leave it. Less than this part of what we saw, and it's left alone. */
const least = (amount: string) => (Number(amount) * 0.98).toFixed(7)

/**
 * One pass over everything found. Something may be refused because it's already gone, or because the address was used
 * somewhere else in the same moment, so nothing here decides whether it worked: look again afterwards.
 *
 * `extras`: what's nice to have but must never hold up the rest. Money that waits, and shares they chose to take out.
 */
export async function clean(
  stellar: Stellar,
  oldKey: Keypair,
  found: Pick<Found, 'offers' | 'permissions' | 'coins'>,
  extras: Partial<Pick<Found, 'waiting' | 'pools'>> = {},
): Promise<void> {
  const { offers, permissions, bare } = toClean(found)
  const owner = oldKey.publicKey()
  const { passphrase } = stellar.network
  const next = async () => (await readAccount(stellar, owner)).sequence + 1n
  const attempt = async (work: () => Promise<unknown>) => {
    try {
      await work()
    } catch (e) {
      if (!(e instanceof Refused)) throw e
    }
  }
  const together = async (operations: xdr.Operation[]) => {
    for (let i = 0; i < operations.length; i += MOST)
      await attempt(async () => {
        const t = new TransactionBuilder(new Account(owner, ((await next()) - 1n).toString()), {
          fee: FEE,
          networkPassphrase: passphrase,
        }).setTimeout(60)
        for (const o of operations.slice(i, i + MOST)) t.addOperation(o)
        const built = t.build()
        built.sign(oldKey)
        return send(stellar, built)
      })
  }

  await together(
    offers.map((o) =>
      Operation.manageSellOffer({
        selling: asset(o.selling),
        buying: asset(o.buying),
        amount: '0',
        price: '1',
        offerId: o.id,
      }),
    ),
  )
  await together(
    (extras.waiting ?? [])
      .filter((w) => w.ready)
      .slice(0, MOST)
      .map((w) => Operation.claimClaimableBalance({ balanceId: w.id })),
  )
  for (const p of extras.pools ?? [])
    await together([
      Operation.liquidityPoolWithdraw({
        liquidityPoolId: p.id,
        amount: p.shares,
        minAmountA: least(p.worth[0]),
        minAmountB: least(p.worth[1]),
      }),
      Operation.changeTrust({
        asset: new LiquidityPoolAsset(asset(p.coins[0]), asset(p.coins[1]), 30),
        limit: '0',
      }),
    ])

  for (const coin of bare)
    await attempt(async () => {
      const draft = new TransactionBuilder(new Account(owner, ((await next()) - 1n).toString()), {
        fee: FEE,
        networkPassphrase: passphrase,
      })
        .addOperation(Operation.createStellarAssetContract({ asset: asset(coin.id) }))
        .setTimeout(60)
        .build()
      const t = await stellar.ask((s) => s.prepareTransaction(draft))
      t.sign(oldKey)
      return send(stellar, t)
    })

  for (const p of permissions)
    await attempt(async () => {
      const tree = takeBack(owner, p, await block(stellar))
      // It's a stranger's contract, and it says itself what it costs. Too dear, and the permission stays, and is said.
      return send(
        stellar,
        await carry(stellar, oldKey, await next(), tree, [asOwner(tree)], 60, undefined, DEAREST),
      )
    })
}
