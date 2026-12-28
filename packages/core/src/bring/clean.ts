/**
 * Puts an address in order before its old key goes off: cancels open offers, takes old permissions back, picks up
 * money that waits for it, leaves trading pools, and makes the contract of any coin that never had one. Signed by the
 * old key. Whoever `sends` it pays for it: our server, or the address itself when there's no server.
 */
import {
  Account,
  LiquidityPoolAsset,
  Operation,
  type Transaction,
  TransactionBuilder,
  type xdr,
} from '@stellar/stellar-sdk'
import { asOwner } from '../chain/approval.ts'
import { asset } from '../chain/coin.ts'
import type { Asked, OldKey } from '../chain/oldkey.ts'
import { draft, Refused, send } from '../chain/send.ts'
import { block, readAccount, type Stellar } from '../chain/stellar.ts'
import { DEAREST, THEIRS } from '../config/index.ts'
import { MOST_STEPS as MOST, toClean } from './count.ts'
import { type Found, takeBack } from './look.ts'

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
  oldKey: OldKey,
  found: Pick<Found, 'offers' | 'permissions' | 'coins'>,
  extras: Partial<Pick<Found, 'waiting' | 'pools'>> = {},
  why: Asked = 'clean',
  sends: (signed: Transaction) => Promise<unknown> = (signed) => send(stellar, signed),
): Promise<void> {
  const { offers, permissions, bare } = toClean(found)
  const owner = oldKey.address
  const seconds = oldKey.theirs ? THEIRS.seconds : 60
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
        const make = async () => {
          const t = new TransactionBuilder(new Account(owner, ((await next()) - 1n).toString()), {
            fee: FEE,
            networkPassphrase: passphrase,
          }).setTimeout(seconds)
          for (const o of operations.slice(i, i + MOST)) t.addOperation(o)
          return t.build()
        }
        return sends(await oldKey.sign(make, why))
      })
  }

  const cancels = offers.map((o) =>
    Operation.manageSellOffer({
      selling: asset(o.selling),
      buying: asset(o.buying),
      amount: '0',
      price: '1',
      offerId: o.id,
    }),
  )
  const claims = (extras.waiting ?? [])
    .filter((w) => w.ready)
    .slice(0, MOST)
    .map((w) => Operation.claimClaimableBalance({ balanceId: w.id }))
  const leaves = (extras.pools ?? []).map((p) => [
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
  // Their own wallet asks once for each hundred. With the key here, one that fails doesn't take the others along.
  if (oldKey.theirs) await together([...cancels, ...claims, ...leaves.flat()])
  else for (const some of [cancels, claims, ...leaves]) await together(some)

  for (const coin of bare)
    await attempt(async () => {
      const make = async () => {
        const plain = new TransactionBuilder(new Account(owner, ((await next()) - 1n).toString()), {
          fee: FEE,
          networkPassphrase: passphrase,
        })
          .addOperation(Operation.createStellarAssetContract({ asset: asset(coin.id) }))
          .setTimeout(seconds)
          .build()
        return stellar.ask((s) => s.prepareTransaction(plain))
      }
      return sends(await oldKey.sign(make, why))
    })

  for (const p of permissions)
    await attempt(async () => {
      const tree = takeBack(owner, p, await block(stellar))
      // It's a stranger's contract, and it says itself what it costs. Too dear, and the permission stays, and is said.
      const make = async () => draft(stellar, owner, await next(), tree, [asOwner(tree)], seconds, DEAREST)
      return sends(await oldKey.sign(make, why === 'clean' ? 'end' : why))
    })
}
