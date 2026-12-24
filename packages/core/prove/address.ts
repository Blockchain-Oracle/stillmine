/**
 * An ordinary test wallet with a life already, for filming and for walking the app: test XLM, 50 real test USDC bought
 * on Stellar's own market, an open offer and a live permission. Prints its words. Test network only.
 */
import { generateMnemonic } from '@scure/bip39'
import { wordlist } from '@scure/bip39/wordlists/english.js'
import { Account, Asset, Keypair, Operation, TransactionBuilder } from '@stellar/stellar-sdk'
import { secretsOf } from '../src/bring/keys.ts'
import { asOwner, block, carry, leaseEnd, readAccount, send } from '../src/chain/index.ts'
import { address, i128, u32 } from '../src/chain/value.ts'
import { USDC } from '../src/config/index.ts'
import { fund, net, ONE, stellar, XLM } from './kit.ts'

const words = generateMnemonic(wordlist, 128)
const [secret] = await secretsOf(words, 1)
const [key, app] = await Promise.all([
  fund(Keypair.fromRawEd25519Seed(secret as Uint8Array<ArrayBuffer>)),
  fund(),
])
const me = key.publicKey()
const dollars = new Asset('USDC', USDC.testnet.split(':')[1])
const number = async () => (await readAccount(stellar, me)).sequence
const t = new TransactionBuilder(new Account(me, String(await number())), {
  fee: '1000',
  networkPassphrase: net.passphrase,
})
  .addOperation(Operation.changeTrust({ asset: dollars }))
  .addOperation(
    Operation.pathPaymentStrictReceive({
      sendAsset: Asset.native(),
      sendMax: '1000',
      destination: me,
      destAsset: dollars,
      destAmount: '50',
      path: [],
    }),
  )
  .addOperation(
    Operation.manageSellOffer({
      selling: Asset.native(),
      buying: dollars,
      amount: '100',
      price: '9',
      offerId: '0',
    }),
  )
  .setTimeout(60)
  .build()
t.sign(key)
await send(stellar, t)
const allow = {
  contract: XLM,
  function: 'approve',
  args: [
    address(me),
    address(app.publicKey()),
    i128(150n * ONE),
    u32(leaseEnd(await block(stellar)) - 1_000),
  ],
  inside: [],
}
await send(stellar, await carry(stellar, key, (await number()) + 1n, allow, [asOwner(allow)]))
console.log(JSON.stringify({ address: me, words }))
