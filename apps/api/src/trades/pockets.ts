/**
 * The same for our own contract, where somebody's long or short on Lumens lies at Blend. Nobody runs a market there who
 * would look at the price, so this does: when it moves, it presses each one that has a stop or a profit. Anybody may do
 * the same a minute later, so a stop also goes off while this is down.
 */
import { Address, scValToNative, type xdr } from '@stellar/stellar-sdk'
import { coinContract, type PocketTrade, pocketCalls, type Stellar } from '@stillmine/core/chain'
import { address, choice, read, symbol } from '@stillmine/core/chain/value'
import { NETWORKS, POCKETS } from '@stillmine/core/config'
import { readPool } from '@stillmine/core/earn'
import { type Ended, type Open, pocketOf } from '@stillmine/core/trade'
import { following } from '../following.ts'
import type { Acts } from '../runner/account.ts'
import { onceEach } from '../runner/once.ts'

const SINCE = 6 * 86_400
/** What pressing did, as the contract says it. */
const [WAITS, PART] = [1, 2]
/** And why it did nothing: the price isn't there, or it's too soon. */
const NOTHING = /Contract, #(8|9)\)/
const MOST = 20_000

interface Told {
  guard: string
  owner: string
  /** It's all closed, and this is how. */
  ended?: Ended
}

export function ourPockets(
  stellar: Stellar,
  p: { whose: (guard: string) => Promise<unknown>; us?: Acts | undefined },
) {
  const { network } = stellar
  const its = POCKETS[network.id]
  if (!its) return undefined
  const [lumens, dollar] = ['native', its.coin].map((c) => coinContract(c, network.passphrase)) as [
    string,
    string,
  ]
  const asks = async <T>(contract: string, name: string, args: xdr.ScVal[] = []): Promise<T | undefined> => {
    if (!p.us) return undefined
    return p.us.ask<T>({ contract, function: name, args, inside: [] })
  }

  // ---- What happened to them -------------------------------------------------------------------------------------------
  const known = new Map<string, { owner: string; guard: string } | undefined>()
  /** Any contract can say it closed a trade. Ours is where its owner and guard put it, and nowhere else. */
  async function whose(contract: string) {
    if (known.has(contract)) return known.get(contract)
    const said = await asks<[string, string]>(contract, 'told').catch((e) => {
      // One that can't answer isn't ours. One we couldn't ask is asked again.
      if (/HostError|Contract|MissingValue/i.test(String(e))) return undefined
      throw e
    })
    const [owner, guard] = said ?? []
    const ours = owner && guard && pocketOf(network, { owner, guard }) === contract && (await p.whose(guard))
    if (known.size > MOST) known.clear()
    known.set(contract, ours ? { owner, guard } : undefined)
    return known.get(contract)
  }
  const events = following<{ at: string; hash: string; over: boolean }>(stellar, {
    filters: [
      {
        type: 'contract',
        topics: ['opened', 'changed', 'closed'].map((n) => [symbol(n).toXdr('base64'), '*']),
      },
    ],
    since: SINCE,
    means: (e) => {
      const said = scValToNative(e.value) as { open?: unknown } | undefined
      const over = scValToNative(e.topic[0] as never) === 'closed' && said?.open === false
      return [{ at: String(e.contractId), hash: e.txHash, over }]
    },
  })
  let todo: { at: string; hash: string; over: boolean }[] = []
  async function next(): Promise<Told[]> {
    todo.push(...(await events.next()).list)
    const all: Told[] = []
    while (todo.length) {
      const h = todo[0] as (typeof todo)[number]
      const theirs = await whose(h.at)
      if (theirs) {
        const t = h.over ? await stellar.ask((s) => s.getTransaction(h.hash)) : undefined
        const ended = t?.status === 'SUCCESS' ? endedOf(t, h, theirs) : undefined
        all.push({ ...theirs, ...(ended && { ended }) })
      }
      todo = todo.slice(1)
    }
    return all
  }

  /** What was in all of it, and what came home in all, also what its owner closed before. */
  function endedOf(
    t: {
      resultMetaXdr: xdr.TransactionMeta
      events?: { contractEventsXdr?: xdr.ContractEvent[][] }
      createdAt: number
    },
    { at, hash }: { at: string; hash: string },
    { owner, guard }: { owner: string; guard: string },
  ): Ended | undefined {
    const [was, is] = tradesIn(t.resultMetaXdr, at)
    if (!was?.open || !is || is.open || was.size <= 0n) return undefined
    let [by, sold, paid] = ['', 0n, 0n]
    for (const e of (t.events?.contractEventsXdr ?? []).flat()) {
      const from = e.contractId ? Address.contract(e.contractId.toBytes()).toString() : ''
      const topics = e.body.value.topics.map((x) => scValToNative(x) as unknown)
      const said = scValToNative(e.body.value.data) as unknown
      if (from === at && topics[0] === 'closed') by = String((said as { by: string }).by)
      if (topics[0] !== 'transfer' || (from !== lumens && from !== dollar)) continue
      const way = topics[2] === its?.pool ? 1n : topics[1] === its?.pool ? -1n : 0n
      const much = way * (typeof said === 'bigint' ? said : (said as { amount: bigint }).amount)
      if (from === lumens) sold += much
      else paid += much
    }
    // Without the exchange nothing was sold: they paid the loan back and have the coins themselves.
    if (!sold) return undefined
    const price = (abs(paid) * 10_000_000n) / abs(sold)
    const near = (n: bigint) => (n > 0n ? Number(abs(price - n)) : Number.POSITIVE_INFINITY)
    return {
      ...{
        by: 'blend',
        id: String(was.number),
        on: 'XLM',
        long: was.long,
        times: was.times,
        at: Number(t.createdAt),
        hash,
      },
      ...{ put: String(was.put), back: String(is.back), size: String(was.worth) },
      from: String((was.worth * 10_000_000n) / was.size),
      price: String(price),
      why:
        by === guard || by === owner
          ? 'self'
          : was.going || near(was.stop) <= near(was.profit)
            ? 'stop'
            : 'profit',
    }
  }

  // ---- And pressing them -----------------------------------------------------------------------------------------------
  const once = onceEach('press-late', network.id)
  /** The last price they were asked at, and those that aren't done with it: a large one sells in pieces. */
  let seen = 0n
  const again = new Set<string>()
  let oracle = ''
  async function press(open: ReadonlyMap<string, { owner: string; trades: Open[] }>) {
    const all = [...open].flatMap(([guard, { owner, trades }]) =>
      trades.flatMap((t) => {
        const at = t.by === 'blend' && (t.stop || t.profit || t.going) && pocketOf(network, { owner, guard })
        return at ? [{ at, number: Number(t.id) }] : []
      }),
    )
    if (!all.length || !p.us) return
    oracle ||= (await readPool(NETWORKS[network.id])).oracle
    const said = await asks<{ timestamp: bigint }>(oracle, 'lastprice', [choice('Stellar', address(lumens))])
    const fresh = said?.timestamp !== seen
    seen = said?.timestamp ?? seen
    for (const { at, number } of all) if (fresh || again.has(at)) void once(at, () => one(at, number, fresh))
  }
  async function one(at: string, number: number, fresh: boolean) {
    const us = p.us as Acts
    const call = pocketCalls(at, us.address).press(number)
    try {
      const would = await us.ask<number>(call)
      // Nobody pays enough yet. That's written down once for each price, and asked again until somebody does.
      if (would !== WAITS || fresh) await us.call(call)
      if (would === WAITS || would === PART) again.add(at)
      else again.delete(at)
    } catch (e) {
      if (!NOTHING.test(String(e))) throw e
      again.delete(at)
    }
  }
  return { next, press }
}

const abs = (n: bigint) => (n < 0n ? -n : n)

/** A pocket's trade before a transaction, and after it. It stands in the contract's own record. */
function tradesIn(
  meta: xdr.TransactionMeta,
  pocket: string,
): [PocketTrade | undefined, PocketTrade | undefined] {
  let [was, is]: [PocketTrade | undefined, PocketTrade | undefined] = [undefined, undefined]
  const all = 'value' in meta && meta.value && 'operations' in meta.value ? meta.value.operations : []
  for (const c of all.flatMap((o) => o.changes)) {
    if (c.type !== 'ledgerEntryState' && c.type !== 'ledgerEntryUpdated') continue
    const { data } = c.value
    if (data.type !== 'contractData' || data.value.key.type !== 'scvLedgerKeyContractInstance') continue
    if (Address.fromScAddress(data.value.contract).toString() !== pocket) continue
    const itself = data.value.val
    const kept = itself.type === 'scvContractInstance' ? (itself.value.storage ?? []) : []
    const trade = kept.find((x) => read<unknown[]>(x.key)?.[0] === 'Trade')?.val
    if (!trade) continue
    if (c.type === 'ledgerEntryState') was ??= read<PocketTrade>(trade)
    else is = read<PocketTrade>(trade)
  }
  return [was, is]
}
