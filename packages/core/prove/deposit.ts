/**
 * A new wallet when nobody gives its first XLM, on testnet: it waits for its owner's own. Too little first, then the
 * rest. The browser forgets everything in between, and the passkey alone has to find the address and its money again.
 * `pnpm prove:deposit`, on a server of its own that has nothing left to give.
 */
import { Account, Asset, Keypair, Operation, TransactionBuilder } from '@stellar/stellar-sdk'
import { readAccount, send } from '../src/chain/index.ts'
import { FINISHES } from '../src/config/index.ts'
import { device, keyring } from './device.ts'
import { house } from './house.ts'
import { fund, log, must, net, ONE, stellar } from './kit.ts'

const own = house(Number(process.env.PORT ?? 8799), { GIFTS: '0' })
const [friend] = await Promise.all([fund(Keypair.random()), own.up()])
async function pays(to: string, xlm: string) {
  const { sequence } = await readAccount(stellar, friend.publicKey())
  const opened = await readAccount(stellar, to).then(
    () => true,
    () => false,
  )
  const t = new TransactionBuilder(new Account(friend.publicKey(), sequence.toString()), {
    fee: '10000',
    networkPassphrase: net.passphrase,
  })
    .addOperation(
      opened
        ? Operation.payment({ destination: to, asset: Asset.native(), amount: xlm })
        : Operation.createAccount({ destination: to, startingBalance: xlm }),
    )
    .setTimeout(60)
    .build()
  t.sign(friend)
  await send(stellar, t)
}
const on = (passkeys = keyring()) => device(own.server, own.url, passkeys)

const first = on()
await first.w.start()
await first.w.create('testnet')
await first.w.confirmKey()
const { stopped, waits: address = '' } = first.w.get()
must(`it waits for money ${JSON.stringify(stopped)}`, stopped?.detail === 'none-left' && !!address)
must('nothing is there yet', (await first.w.deposit()) === undefined)
log('D', 'nobody gives anything, so it shows its address and waits', address)

const again = device(own.server, own.url, first.passkeys, first.kept())
await again.w.start()
must('closed and opened, the address is there without the passkey', again.w.get().waits === address)

// The browser forgot everything. All that's left is the passkey.
const wiped = on(first.passkeys)
await wiped.w.start()
must('an empty address is no wallet yet', (await wiped.w.open('testnet')) === 'none')
must(
  'and somebody else’s passkey finds nothing',
  (await on()
    .w.start()
    .then(async () => {
      const other = on()
      await other.w.start()
      await other.passkeys.create('Other')
      return other.w.open('testnet')
    })) === 'none',
)

await pays(address, '2')
const short = await first.w.deposit()
must('it says how much is missing', short?.units === 2n * ONE && short.missing === FINISHES - 2n * ONE)
await wiped.w.open('testnet')
const { stopped: why, waits } = wiped.w.get()
must(`the passkey alone finds it, and asks for the rest ${JSON.stringify(why)}`, why?.code === 'too-little')
must('at the same address', waits === address && why?.detail === String(FINISHES - 2n * ONE))
log('D', '2 XLM came. The browser was wiped, and the passkey found it')

await pays(address, '3.5')
must('that’s enough', (await wiped.w.deposit())?.missing === 0n)
await wiped.w.carryOn()
const made = wiped.w.get()
must(`finished ${JSON.stringify(made.stopped)}`, made.phase === 'open' && made.wallet?.owner === address)
const { oldKey, xlm } = await readAccount(stellar, address)
must('its first key is off', oldKey === 0)
must(`and all of it is still theirs: ${xlm}`, xlm === FINISHES)
log('D', 'finished with 5.5 XLM of their own, and none of it was spent')

await first.w.carryOn()
must(
  'the first browser finds it finished',
  first.w.get().phase === 'open' && first.w.get().wallet?.owner === address,
)
log('D', 'PASSED')
process.exit(0)
