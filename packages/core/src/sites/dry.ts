/**
 * What a site's paper would do if it landed now. Stellar itself tries it, without anything happening, and says which
 * coins would move from whom to whom. A paper without a contract says all of that itself, so nobody has to be asked.
 */
import { Address, rpc, scValToNative, Transaction, xdr } from '@stellar/stellar-sdk'
import { invocation } from '../chain/approval.ts'
import { coinContract } from '../chain/coin.ts'
import type { Tree } from '../chain/guard.ts'
import { idIn, isItemId, itemNumber } from '../chain/items.ts'
import type { Stellar } from '../chain/stellar.ts'
import { hex } from '../chain/value.ts'
import { type Moves, type Paper, SiteStop, treeOf } from './ask.ts'

export interface Does {
  /** What this address gives. Never less than what it's asked to say yes to. */
  leaves: Moves[]
  arrives: Moves[]
  /** What somebody else ends up with that this address didn't hand them. `plain`: no exchange on the way does that. */
  others: (Moves & { to: string; plain: boolean })[]
}

interface Move extends Moves {
  from?: string
}

/** Anyone's contract can announce a transfer of "USDC". A coin is only called by its name when it says so itself. */
function coinSaying(contract: string, last: unknown, passphrase: string) {
  if (typeof last !== 'string' || (last !== 'native' && !last.includes(':'))) return contract
  try {
    return coinContract(last, passphrase) === contract ? last : contract
  } catch {
    return contract
  }
}

/** One movement, from the log of the dry run. Nothing if it's about something else. */
export function moveIn({ event: e }: xdr.DiagnosticEvent, passphrase: string): Move | undefined {
  if (e.type.name !== 'contract' || !e.contractId) return undefined
  const { topics, data } = e.body.value
  const [what, ...rest] = topics
  const name = what?.type === 'scvSymbol' ? String(what.value) : ''
  if (!['transfer', 'mint', 'burn', 'clawback'].includes(name)) return undefined
  const contract = Address.contract(e.contractId.toBytes()).toString()
  const people = rest.filter((t) => t.type === 'scvAddress').map((t) => String(scValToNative(t)))
  const last = rest.at(-1)
  const coin = coinSaying(contract, last?.type === 'scvString' ? scValToNative(last) : undefined, passphrase)
  const said = scValToNative(data) as bigint | { amount?: unknown }
  const units = typeof said === 'object' && said ? said.amount : said
  const item = () => {
    const id = idIn(data, topics)
    return { units: 1n, item: id ? itemNumber(id) : '' }
  }
  const amount = typeof units === 'bigint' && !isItemId(data) ? { units } : item()
  if (amount.units <= 0n) return undefined
  const sides =
    name === 'transfer'
      ? { from: people[0], to: people[1] }
      : name === 'mint'
        ? { to: people.at(-1) }
        : { from: people[0] }
  return { coin, ...amount, ...sides }
}

/** What moves: a coin, or one thing of a collection. */
const thing = (m: Moves) => `${m.coin} ${m.item ?? 'coin'}`
/** The same coin more than once is one amount. */
function together(all: Moves[]): Moves[] {
  const sums = new Map<string, Moves>()
  for (const m of all) {
    const key = `${thing(m)} ${m.to ?? ''}`
    const before = sums.get(key)
    sums.set(key, before ? { ...before, units: before.units + m.units } : { ...m })
  }
  return [...sums.values()]
}
const total = (all: Moves[], of: Moves) =>
  all.reduce((n, m) => (thing(m) === thing(of) ? n + m.units : n), 0n)
const named = ({ coin, units, item }: Moves) => ({ coin, units, ...(item !== undefined && { item }) })

/** Puts what it asks for and what the dry run showed side by side. */
export function weigh(paper: Paper, moves: Move[], owner: string, passphrase: string): Does {
  // Its calls name a coin by its contract. The log says which one that is.
  const names = new Map(
    moves
      .flatMap((m) => (m.coin.includes(':') || m.coin === 'native' ? [m.coin] : []))
      .map((coin) => [coinContract(coin, passphrase), coin] as const),
  )
  const asked = paper.leaves.map((m) => ({ ...m, coin: names.get(m.coin) ?? m.coin }))
  const [out, back] = [moves.filter((m) => m.from === owner), moves.filter((m) => m.to === owner)]
  // Taken with a permission it gave before: no yes is asked for that, and it leaves all the same.
  const unasked = together(out).filter((m) => total(out, m) > total(asked, m))
  const covered = new Set(unasked.map(thing))
  const leaves = together([...asked.filter((m) => !covered.has(thing(m))), ...unasked]).map((m) => ({
    ...named(m),
    ...(m.to && { to: m.to }),
  }))

  const net = new Map<string, Map<string, Moves>>()
  const add = (who: string | undefined, m: Moves, units: bigint) => {
    if (!who || who === owner) return
    const its = net.get(who) ?? new Map<string, Moves>()
    const had = its.get(thing(m))?.units ?? 0n
    net.set(who, its.set(thing(m), { ...named(m), units: had + units }))
  }
  for (const m of moves) {
    if (m.from !== owner) add(m.to, m, m.units)
    add(m.from, m, -m.units)
  }
  const others = [...net].flatMap(([to, its]) => {
    // A pool on the way takes one coin and gives another. A person, or an address the call names, only gets.
    const gives = [...its.values()].some((m) => m.units < 0n)
    const plain = !gives || !to.startsWith('C') || paper.named.includes(to)
    return [...its.values()].flatMap((m) => (m.units > 0n ? [{ ...m, to, plain }] : []))
  })
  const arrives = together([...paper.arrives, ...back.map(named)])
  return { leaves, arrives, others }
}

/** One yes with everything under it. The order of what's inside doesn't matter to Stellar. */
const yesTo = (t: Tree): string => {
  const { contract, function: name, args } = t
  return JSON.stringify([
    hex(invocation({ contract, function: name, args, inside: [] }).toXdr()),
    t.inside.map(yesTo).sort(),
  ])
}
/** The first of these that isn't needed. Two of the same need two. */
export function unused(agrees: Tree[], needed: Tree[]): Tree | undefined {
  const left = needed.map(yesTo)
  return agrees.find((t) => {
    const at = left.indexOf(yesTo(t))
    if (at >= 0) left.splice(at, 1)
    return at < 0
  })
}
/** The same paper without any yes in it. Asked about that, Stellar says which ones it needs. */
function bare(t: Transaction): Transaction {
  const { tx } = t.toEnvelope().value as { tx: xdr.Transaction }
  const operations = tx.operations.map((o) =>
    o.body.type === 'invokeHostFunction'
      ? new xdr.Operation({
          sourceAccount: o.sourceAccount,
          body: xdr.OperationBody.invokeHostFunction(
            new xdr.InvokeHostFunctionOp({ hostFunction: o.body.value.hostFunction, auth: [] }),
          ),
        })
      : o,
  )
  const envelope = new xdr.TransactionV1Envelope({
    tx: new xdr.Transaction({ ...tx, operations }),
    signatures: [],
  })
  return new Transaction(
    xdr.TransactionEnvelope.envelopeTypeTx(envelope).toXdr('base64'),
    t.networkPassphrase,
  )
}
async function needs(stellar: Stellar, t: Transaction): Promise<Tree[]> {
  const answer = await stellar.ask((s) => s.simulateTransaction(bare(t), undefined, 'record'))
  if (rpc.Api.isSimulationError(answer)) throw new SiteStop('fails', answer.error)
  return (answer.result?.auth ?? []).flatMap((a) =>
    a.credentials.type === 'sorobanCredentialsSourceAccount' ? [treeOf(a.rootInvocation)] : [],
  )
}

/** `fails`: Stellar says it wouldn't work. Signing it would only cost its fee. */
export async function tryOut(stellar: Stellar, paper: Paper, owner: string): Promise<Does> {
  const { passphrase } = stellar.network
  if (!paper.t.operations.some((o) => o.type === 'invokeHostFunction'))
    return weigh(paper, [], owner, passphrase)
  const tried = () =>
    Promise.all([
      stellar.ask((s) => s.simulateTransaction(paper.t, undefined, 'enforce')),
      paper.agrees.length ? needs(stellar, paper.t) : [],
    ])
  let [answer, needed] = await tried()
  // A yes in it that isn't used now could be used later, for something nobody was shown: the contract that has it may
  // wait for that. What it needs can change from one block to the next, so a difference is looked at twice.
  if (unused(paper.agrees, needed)) {
    await new Promise((done) => setTimeout(done, 1_000))
    ;[answer, needed] = await tried()
  }
  if (rpc.Api.isSimulationError(answer)) throw new SiteStop('fails', answer.error)
  const extra = unused(paper.agrees, needed)
  if (extra) throw new SiteStop('unreadable', `a yes that isn’t used: ${extra.function}`)
  const moves = answer.events.flatMap((e) =>
    e.inSuccessfulContractCall ? (moveIn(e, passphrase) ?? []) : [],
  )
  return weigh(paper, moves, owner, passphrase)
}
