/**
 * Other wallets in this browser, through the piece of code every Stellar site shares. Each one's part is a few lines
 * that pass a question on, so they load only when somebody wants to connect. Its own window isn't used: ours says what
 * each yes is for.
 *
 * LOBSTR and xBull aren't here: the only code that reaches their extensions is GPL and AGPL.
 */
import type { ModuleInterface } from '@creit.tech/stellar-wallets-kit/types'
import { NETWORKS } from '@stillmine/core/config'
import { type Outside, TheirsError, type TheirTrouble } from '@stillmine/core/wallet'

const load = async (): Promise<ModuleInterface[]> => {
  const [varial, rabet, hana, klever, onekey, bitget] = await Promise.all([
    import('@creit.tech/stellar-wallets-kit/modules/varial'),
    import('@creit.tech/stellar-wallets-kit/modules/rabet'),
    import('@creit.tech/stellar-wallets-kit/modules/hana'),
    import('@creit.tech/stellar-wallets-kit/modules/klever'),
    import('@creit.tech/stellar-wallets-kit/modules/onekey'),
    import('@creit.tech/stellar-wallets-kit/modules/bitget'),
  ])
  return [
    new varial.VarialModule(),
    new rabet.RabetModule(),
    new hana.HanaModule(),
    new klever.KleverModule(),
    new onekey.OneKeyModule(),
    new bitget.BitgetModule(),
  ]
}
let loaded: Promise<ModuleInterface[]> | undefined
const all = () => {
  loaded ??= load()
  // A part that didn't come isn't kept: the next press asks for it again.
  loaded.catch(() => {
    loaded = undefined
  })
  return loaded
}

/** One that takes longer than this to say it's here isn't. */
const ANSWERS = 1_000
const within = <T>(work: Promise<T>, late: T): Promise<T> =>
  Promise.race([work.catch(() => late), new Promise<T>((done) => setTimeout(() => done(late), ANSWERS))])

/** The numbers are Stellar's own standard for wallets (SEP-43). Not every wallet uses them, so its words count too. */
const REFUSED = -4
function troubleOf(e: unknown): TheirTrouble {
  const { code, message = '' } = (e ?? {}) as { code?: number; message?: string }
  if (code === REFUSED || /reject|declin|denied|cancel|refus/i.test(String(message))) return 'refused'
  if (/not (connected|installed|available|found)/i.test(String(message))) return 'gone'
  return 'silent'
}
const asTheirs = (e: unknown) =>
  e instanceof TheirsError ? e : new TheirsError(troubleOf(e), String((e as Error)?.message ?? e))

export function browserOutside(): Outside {
  const find = async (id: string) => {
    const m = (await all()).find((x) => x.productId === id)
    if (!m || !(await within(m.isAvailable(), false))) throw new TheirsError('gone')
    return m
  }
  /** Not every wallet can say which network it's on. Then what comes back still has to be right to be sent. */
  const onNetwork = async (m: ModuleInterface, passphrase: string) => {
    const now = await within(
      m.getNetwork().then((n) => n.networkPassphrase),
      undefined,
    )
    if (now && now !== passphrase) throw new TheirsError('network')
  }
  return {
    async list() {
      const here = await Promise.all(
        (await all()).map(async (m) => (await within(m.isAvailable(), false)) && m),
      )
      return here.flatMap((m) => (m ? [{ id: m.productId, name: m.productName }] : []))
    },
    async connect(id, network) {
      try {
        const m = await find(id)
        const { address } = await m.getAddress()
        await onNetwork(m, NETWORKS[network].passphrase)
        if (!/^G[A-Z2-7]{55}$/.test(address)) throw new TheirsError('address')
        return address
      } catch (e) {
        throw asTheirs(e)
      }
    },
    async sign(id, envelope, { network, address }) {
      const { passphrase } = NETWORKS[network]
      try {
        const m = await find(id)
        await onNetwork(m, passphrase)
        const { signedTxXdr } = await m.signTransaction(envelope, { networkPassphrase: passphrase, address })
        return signedTxXdr
      } catch (e) {
        throw asTheirs(e)
      }
    },
  }
}
