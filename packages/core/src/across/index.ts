/**
 * Dollars to another network, over Circle's own bridge. They're taken out of the world here, and Circle makes the same
 * number new there: nobody holds them in between. Loads Stellar's library.
 */
import {
  type ActionNumber,
  block,
  coinContract,
  dryRun,
  guardCalls,
  newNumber,
  onlyThese,
  type Stellar,
  type Tree,
  WeStop,
} from '../chain/index.ts'
import { address, bytes, fromHex, hex, i128, list, read, u32 } from '../chain/value.ts'
import { BLOCKS, BRIDGE, OTHERS, otherBy, USDC } from '../config/index.ts'
import type { Out } from '../flow/action.ts'
import { isNobody, isOn, landsAt, outOf } from './address.ts'
import { feeTo, whole } from './circle.ts'
import { CARRY, carriedTo, carryTo, fromLetters } from './letters.ts'
import { whoIs } from './who.ts'

export * from './address.ts'
export * from './circle.ts'

/** Anyone may bring it to its end, so it can't get stuck with someone. */
const ANYONE = '0'.repeat(64)
/** Once Stellar has it, it stays. */
const SURE = 2_000

/** What the guard is asked to do: let Circle's bridge take this much, and have it send that on. */
export function outTree(
  { id, passphrase }: Stellar['network'],
  { guard, what }: { guard: string; what: Out },
  number: ActionNumber,
): Tree {
  const { takes } = BRIDGE[id]
  const coin = coinContract(USDC[id], passphrase)
  const amount = BigInt(what.amount)
  const me = address(guard)
  const whose = what.there === 'solana' && fromLetters(what.to)
  return guardCalls(guard).run(
    number,
    [{ coin, take: amount, least: 0n }],
    [
      {
        contract: coin,
        function: 'approve',
        args: [me, address(takes), i128(amount), u32(number.made + BLOCKS.number)],
      },
      {
        contract: takes,
        function: 'deposit_for_burn_with_hook',
        args: [
          ...[me, i128(amount), u32(OTHERS[what.there].number)],
          bytes(fromHex(landsAt(id, what.there, what.to))),
          ...[
            address(coin),
            bytes(fromHex(ANYONE)),
            i128(BigInt(what.fee)),
            u32(SURE),
            bytes(fromHex(whose ? carryTo(whose, what.opens) : CARRY)),
          ],
        ],
      },
    ],
  )
}

/** What keeps it from arriving, whatever Stellar says. */
export function outStops(
  network: Stellar['network']['id'],
  w: Out,
): 'too-little' | 'not-allowed' | undefined {
  const [amount, fee] = [BigInt(w.amount), BigInt(w.fee)]
  if (w.coin.id !== USDC[network] || !isOn(w.there, w.to) || isNobody(network, w.to)) return 'not-allowed'
  // The seventh place would stay behind, and what's all fee never arrives.
  if (amount !== whole(amount) || fee <= 0n || fee !== whole(fee)) return 'not-allowed'
  return amount > fee ? undefined : 'too-little'
}

/**
 * What a guard is asked to send to another network, if it's that. Written out again from what it says and compared, so
 * there's no room in it for anything else.
 */
export function outIn(network: Stellar['network'], tree: Tree): Out | undefined {
  const [number, , calls] = tree.args.map((a) => read<unknown>(a)) as [
    ActionNumber,
    unknown,
    { args: unknown[] }[] | undefined,
  ]
  const [, amount, there, to, , , fee, , words] = calls?.[1]?.args ?? []
  const id = typeof there === 'number' ? otherBy(there) : undefined
  if (!id || typeof amount !== 'bigint' || typeof fee !== 'bigint' || !(to instanceof Uint8Array))
    return undefined
  const whose =
    id !== 'solana' ? { to: outOf(id, hex(to)) } : words instanceof Uint8Array && carriedTo(hex(words))
  if (!whose) return undefined
  const what: Out = {
    ...{ kind: 'out', coin: { id: USDC[network.id], code: 'USDC' }, there: id },
    ...{ amount: `${amount}`, fee: `${fee}`, ...whose },
  }
  if (to.length !== 32 || outStops(network.id, what)) return undefined
  const again = outTree(network, { guard: tree.contract, what }, number)
  return list(again.args).toXdr('base64') === list(tree.args).toXdr('base64') ? what : undefined
}

/** Asks what it costs right now, then tries it out for real. What it says is exactly what they'd sign. */
export async function prepareOut(
  stellar: Stellar,
  p: { guard: string; owner: string; what: Out; number?: ActionNumber },
) {
  const { guard, owner } = p
  const { id } = stellar.network
  const { opens: _, ...rest } = p.what
  // On Solana, dollars sent to what isn't a person's own address are out of everyone's reach. So that's looked at every time.
  const [whose, made] = await Promise.all([
    rest.there === 'solana' ? whoIs(id, rest.there, rest.to) : undefined,
    p.number ?? block(stellar).then(newNumber),
  ])
  if (whose?.is === 'not-one' || whose?.is === 'shut') throw new WeStop('not-allowed')
  const fee = await feeTo(id, rest.there, whose?.opens)
  const what: Out = { ...rest, fee: `${fee}`, ...(whose?.opens && { opens: true }) }
  const stops = outStops(id, what)
  if (stops) throw new WeStop(stops)
  const tree = outTree(stellar.network, { guard, what }, made)
  const dry = await dryRun(stellar, owner, tree)
  onlyThese(dry.result?.auth ?? [], [{ by: guard, tree }])
  return { what, tree, number: made, block: dry.latestLedger, at: Date.now() }
}

/** Hands dollars from another network over to whoever Circle's words name. Anyone can, and nobody can change who that is. */
export const bringTree = (network: Stellar['network']['id'], message: string, attestation: string): Tree => ({
  contract: BRIDGE[network].gives,
  function: 'mint_and_forward',
  args: [bytes(fromHex(message.slice(2))), bytes(fromHex(attestation.slice(2)))],
  inside: [],
})
