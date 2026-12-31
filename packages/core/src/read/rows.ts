/** Turns Stellar's public history into rows a person understands. */
import { carriedTo, fromHex, inLetters } from '../across/letters.ts'
import { contractIn } from '../address.ts'
import {
  BRIDGE,
  DEPOSIT_MEMO,
  FINISHES,
  LEND,
  LENDING,
  LINK,
  NOETHER,
  type OtherId,
  OURS,
  otherBy,
  POCKETS,
  ROUNDS,
  TRADE,
  type TradeCoin,
  VAULTS,
  type VaultId,
  ZENEX,
} from '../config/index.ts'
import { type Earn, goesIn, type Item, type Memo, type Trade } from '../flow/action.ts'
import { fromUnits, toUnits } from '../money.ts'
import { type Round, roundName, type Side } from '../rounds/check.ts'
import { coinOf, filled, memoOf, type Story } from './helpers.ts'
import { plain } from './plain.ts'

export interface Row {
  /** Where it stands in the history. */
  id: string
  /** Its public record. Our own running actions meet their public row by this. */
  hash: string
  at: number
  kind:
    | 'sent'
    | 'received'
    /** A collectible somebody else moved: a sale, or a permission given long ago. */
    | 'left'
    | 'opened'
    | 'protected'
    /** Stellar's deposit, put down by our server. Nobody's money to spend, so it isn't money that came. */
    | 'deposit'
    | 'coin-added'
    | 'coin-gone'
    | 'security'
    /** Someone was given a permission to take a coin, or lost it. */
    | 'allowed'
    | 'ended'
    /** An offer on Stellar's own market, placed or changed, or taken away. */
    | 'offer'
    | 'offer-ended'
    | 'swapped'
    /** Lent, borrowed, or brought back from there: `does` says which. */
    | 'earn'
    /** Put on a round of Up or Down, and what came of one: `round` says which. */
    | 'bet'
    | 'paid-out'
    /** Into a trade, long or short, and out of one: `trade` says more. */
    | 'trade'
    | 'trade-back'
    /** Money that was waiting for this address. */
    | 'picked-up'
    | 'pool'
    /** Meant for an exchange that didn't take it, so it came back. */
    | 'back'
    | 'app'
  coin?: { id: string; code: string }
  /** Exact decimal text. */
  amount?: string
  /** What our server put down as Stellar's deposit when it opened this wallet. It isn't in `amount`. */
  deposit?: string
  does?: Earn['does']
  /** Up or Down. `puts` is what stands on that side, in dollars, whatever it was paid with. */
  round?: { name: string; side?: Side; puts?: string }
  /** Long or short. An opening says all of it. What came after only says which one, by its market's own number. */
  trade?: {
    does: Trade['does'] | 'by-itself'
    on?: TradeCoin
    long?: boolean
    times?: number
    puts?: string
    id?: string
  }
  /** Lent or paid back with another coin: what it became on the way in. `coin` and `amount` are what left. */
  into?: { coin: { id: string; code: string }; amount: string }
  /** A little of another coin that went with it, for what `coin` was short of. */
  also?: { coin: { id: string; code: string }; amount: string }
  /** What stood behind a loan and came home with the last of it paid back. It isn't in `amount`. */
  home?: { coin: { id: string; code: string }; amount: string }
  /** Somebody's vault, instead of the pool. */
  vault?: VaultId
  /** What a swap took for it, or what was put down for a loan. `coin` and `amount` are what it brought. */
  gave?: { coin: { id: string; code: string }; amount: string }
  /** A collectible, instead of a coin. */
  item?: Pick<Item, 'collection' | 'id' | 'number' | 'name'> & {
    /** Nobody here asked for it. Its name and picture could be an advert, or worse. */
    strange?: boolean
  }
  /** Only our server says so: Stellar couldn't be asked, or it's older than its log. It's shown, and never as news. */
  unsure?: true
  /** When it landed, by this device's clock, as Stellar's own log has it. Missing if that wasn't asked. */
  landed?: number
  /** The other side. */
  who?: string
  memo?: Memo
  /** It's still at the one-time address that pays an exchange. Its number lets the passkey fetch it back. */
  halfway?: { address: string; number: string }
  /** It went by link. On the sender's side, its number lets the passkey make the link again. */
  link?: {
    /** When it goes back, or would have. */
    until: number
    address: string
    number?: string
    /** `open`: nobody has taken it yet. */
    state: 'open' | 'taken' | 'back'
    /** When that was. */
    over?: number
  }
  /** Dollars that came from another network, or went there. Without `id` it's one we don't know. */
  across?: {
    id?: OtherId
    /** Who sent them there, or who gets them: `0x…`. */
    who: string
    /** What getting there cost. It's part of the amount. */
    fee?: string
  }
  /** Quantum-safe before too: this closed it after a change. */
  again?: true
  /** The one-time address it went through. It's the sender an exchange sees. */
  through?: string
  /** The contract that put money at an address where it still waits. Only their own guard can fetch it back. */
  via?: string
  /** What Stellar charged, in XLM, and who paid that. */
  fee?: { xlm: string; by: string }
}

export interface Moved {
  asset_type: string
  asset_code?: string
  asset_issuer?: string
  from?: string
  to?: string
  amount: string
}
/** What went in on Stellar's own market, where it isn't the coin that came out. */
interface Source {
  source_asset_type?: string
  source_asset_code?: string
  source_asset_issuer?: string
  source_amount?: string
}
export interface Operation extends Partial<Moved>, Source {
  id: string
  paging_token: string
  type: string
  created_at: string
  transaction_hash: string
  account?: string
  /** Who signed for it. */
  source_account?: string
  /** Where a closed address left everything. */
  into?: string
  to_muxed?: string
  funder?: string
  starting_balance?: string
  master_key_weight?: number
  signer_key?: string
  signer_weight?: number
  /** How much of a coin an address takes. Nothing: it took that coin off itself. */
  limit?: string
  asset_balance_changes?: Moved[]
  /** What a contract was called with, in Stellar's own bytes: the contract, the function, then its arguments. */
  parameters?: { value: string }[]
  transaction?: { memo?: string; memo_type: string; fee_charged: string; fee_account: string }
}

/** What had to be asked for on the side: one-time addresses, and what closed addresses brought. */
export interface Aside {
  stories: ReadonlyMap<string, Story>
  /** The same for one-time addresses of others that paid this wallet: behind a link, or to carry a memo. */
  links: ReadonlyMap<string, Story>
  merged: ReadonlyMap<string, string>
}
export const NOTHING_ASIDE: Aside = { stories: new Map(), links: new Map(), merged: new Map() }

/**
 * Anyone can write those words with a payment, and anyone can close their own addresses into somebody else's. So only so
 * many of each are looked up for one page. The others are shown as they are.
 */
const MOST = 20

/** Addresses that may have been one-time ones of theirs, and the operations that closed any address into theirs. */
export function toAsk(operations: Operation[], me: string) {
  // Nobody else can write these: it's their own money that went there.
  const used = new Set(operations.flatMap((o) => filled(o, me)?.address ?? []))
  let others = 0
  const closed = operations.filter(
    (o) =>
      o.type === 'account_merge' && o.into === me && !!o.account && (used.has(o.account) || others++ < MOST),
  )
  // Nobody can pay back an address that lived for a few seconds. Somebody else always pays the fee of one.
  const links = operations.flatMap(({ type, to, from, transaction: t }) =>
    type === 'payment' && to === me && from && from !== me && t?.memo
      ? t.memo === LINK.memo || t.fee_account !== from
        ? [from]
        : []
      : [],
  )
  return {
    addresses: [...new Set([...closed.map((o) => o.account as string), ...used])],
    links: [...new Set(links)].slice(0, MOST),
    closed,
  }
}

type Part = Pick<Row, 'kind' | 'coin' | 'amount' | 'who'> &
  Partial<
    Pick<
      Row,
      | 'gave'
      | 'deposit'
      | 'does'
      | 'into'
      | 'vault'
      | 'round'
      | 'trade'
      | 'hash'
      | 'memo'
      | 'halfway'
      | 'through'
      | 'link'
      | 'across'
      | 'via'
    >
  >

function throughHelper(
  { address, money, number, link: until }: NonNullable<ReturnType<typeof filled>>,
  s: Story | undefined,
): Part {
  const part = { coin: coinOf(money), amount: money.amount }
  if (until) {
    // It stays the payment they made: that's where it stands in their history, however long it waits.
    const link = { until, address, number, ...(s?.over && { over: s.over }) }
    if (!s || s.end === 'open') return { ...part, kind: 'sent', link: { ...link, state: 'open' } }
    if (s.end === 'back') return { ...part, kind: 'back', link: { ...link, state: 'back' } }
    return { ...part, kind: 'sent', who: s.to, link: { ...link, state: 'taken' } }
  }
  if (!s || s.end === 'open') return { ...part, kind: 'sent', halfway: { address, number } }
  if (s.end === 'back') return { ...part, kind: 'back', hash: s.hash }
  return { ...part, kind: 'sent', who: s.to, memo: s.memo, hash: s.hash, through: address }
}

function moved(m: Partial<Moved>, me: string): Part | undefined {
  if (m.from === m.to || (m.from !== me && m.to !== me)) return undefined
  // Stellar lets anyone move nothing from anyone to anyone. It's how a thief gets into a list of people you've paid.
  if (!m.amount || toUnits(m.amount) <= 0n) return undefined
  const out = m.from === me
  return { kind: out ? 'sent' : 'received', coin: coinOf(m), amount: m.amount, who: out ? m.to : m.from }
}

/**
 * One coin went and another came, in one call: they swapped, whoever carried it. What an exchange didn't use comes back
 * in the same call, so each coin is counted once, with what's left of it. Unless the call was their own, `who` is where
 * the coin went: `asTheirs` says whether that makes it their swap.
 */
function swappedIn(list: Moved[], me: string, theirs: boolean): Part | undefined {
  const { went, came, who, others } = netOf(list, me)
  if (!went || !came || others) return undefined
  // A coin's maker can take it back, and then nobody got it.
  if (!theirs && !who) return undefined
  const swap = { kind: 'swapped', ...came, gave: went } as const
  return theirs ? swap : who?.length === 1 ? { ...swap, who: who[0] } : undefined
}

/** What's left of it all: the one coin that went and the one that came. `who`: everyone their money went to. */
function netOf(list: Moved[], me: string) {
  const by = new Map<string, { coin: ReturnType<typeof coinOf>; units: bigint }>()
  for (const m of list) {
    const p = moved(m, me)
    if (!p?.coin || !p.amount) continue
    const units = toUnits(p.amount) * (p.kind === 'sent' ? -1n : 1n)
    by.set(p.coin.id, { coin: p.coin, units: (by.get(p.coin.id)?.units ?? 0n) + units })
  }
  const left = [...by.values()].filter((c) => c.units)
  const said = (c?: (typeof left)[number]) =>
    c && { coin: c.coin, amount: fromUnits(c.units < 0n ? -c.units : c.units) }
  const [went, came] = [left.find((c) => c.units < 0n), left.find((c) => c.units > 0n)]
  const to = [...new Set(list.filter((m) => m.from === me && m.to !== me).map((m) => m.to))]
  // Two that went, and nothing else: one of them made up what the other was short of.
  const also = left.length === 2 && !came && left.map((c) => said(c) as NonNullable<ReturnType<typeof said>>)
  return {
    ...{ went: said(went), came: said(came), also: also || undefined },
    ...{ others: left.length > Number(!!went) + Number(!!came), who: to.some((x) => !x) ? undefined : to },
  }
}

/** The word "run", the way Stellar writes it. */
const RUN = 'AAAADwAAAANydW4A'
/** The pool's own numbers for what can be asked of it, in its order. */
const ASKED: readonly Earn['does'][] = ['lend', 'take-out', 'put-down', 'take-back', 'borrow', 'pay-back']
/** Every one, also those we no longer send anyone to: what happened there still has its name. */
const POOLS = new Set(Object.values(LENDING).flatMap((l) => l.pools))

/** The pools' coins by their contracts, for what's lent in one coin and paid with another. */
const COINS = new Map(
  Object.values(LEND).flatMap((l) => Object.entries(l.coins).map(([id, contract]) => [contract, id])),
)
const IN_VAULTS = new Map(
  Object.values(VAULTS).flatMap((all) => Object.entries(all).map(([id, v]) => [v.at, id as VaultId])),
)
const VAULT_COINS = new Map(
  Object.values(VAULTS).flatMap((all) => Object.entries(all).map(([id, v]) => [id as VaultId, v.coin])),
)
const TURNS: Record<string, Earn['does']> = { deposit: 'lend', withdraw: 'take-out', redeem: 'take-out' }

/** Lumens the pool gave back while a loan was paid: they stood behind it. */
function cameHome(list: Moved[], guard: string | undefined) {
  const its = list.filter((m) => m.from && POOLS.has(m.from) && m.to === guard && coinOf(m).id === 'native')
  const [as] = its
  if (!as) return undefined
  const amount = fromUnits(its.reduce((n, m) => n + toUnits(m.amount ?? '0'), 0n))
  return { as: { ...as, amount }, coin: coinOf(as), amount }
}

type Sum = { coin: { id: string; code: string }; amount: string }
/** The last of a loan, paid with what they had of its coin and a little of another one. */
function shortOf(list: Moved[], pool: string | undefined, its: string | undefined, both: Sum[]) {
  const [main, also] = [both.find((c) => c.coin.id === its), both.find((c) => c.coin.id !== its)]
  if (!pool || !main || !also) return undefined
  const paid = list.reduce((n, m) => {
    if (coinOf(m).id !== its) return n
    const units = toUnits(m.amount)
    return m.to === pool ? n + units : m.from === pool ? n - units : n
  }, 0n)
  return { ...main, also, into: { coin: main.coin, amount: fromUnits(paid) } }
}

/** Lending to the pool or to a vault, or borrowing, through a guard. Its call says what it was, and Stellar what moved. */
function pooledIn(o: Operation, me: string): Part | undefined {
  const [guard, name, , , asked] = o.parameters ?? []
  if (name?.value !== RUN || !guard || !asked) return undefined
  const calls = plain(asked.value) as { contract?: string; function?: string; args?: unknown[] }[] | undefined
  const call = Array.isArray(calls) ? calls.at(-1) : undefined
  // The exchange comes first when it's paid with another coin.
  if (!call || !calls || calls.length > 2) return undefined
  const vault = IN_VAULTS.get(call.contract ?? '')
  if (!vault && !POOLS.has(call.contract ?? '')) return undefined
  const requests = call.args?.[3] as
    | { request_type?: number; address?: string; amount?: bigint }[]
    | undefined
  // The last of a loan, with what stood behind it coming home after it.
  const asks = !vault && Array.isArray(requests) ? requests : []
  const last = asks.find((r) => ASKED[r.request_type ?? -1] === 'pay-back') ?? asks.at(-1)
  const does = vault
    ? TURNS[call.function ?? '']
    : call.function === 'claim'
      ? 'collect'
      : ASKED[last?.request_type ?? -1]
  const list = o.asset_balance_changes ?? []
  const home = does === 'pay-back' && cameHome(list, contractIn(guard.value))
  // Put back into the sum, so what the loan itself took is what's left of it.
  const net = home ? [...list, { ...home.as, from: me, to: home.as.to }] : list
  const { went, came, others, also } = netOf(net, me)
  const short =
    also && does === 'pay-back' && shortOf(list, call.contract, COINS.get(last?.address ?? ''), also)
  const main = does && (goesIn(does) ? went : came)
  if (!main || (others && !short)) return undefined
  const more = { ...(vault && { vault }), ...(home && { home: { coin: home.coin, amount: home.amount } }) }
  const part = { kind: 'earn', does, ...main, who: contractIn(guard.value), ...more } as const
  if (short) return { ...part, ...short }
  // What stands before a vault giving money back is only the permission to take its shares.
  if (calls.length > 1 && !(vault && calls[0]?.function === 'approve')) {
    const [coin, amount] = vault
      ? [VAULT_COINS.get(vault), call.args?.find((x) => typeof x === 'bigint')]
      : [COINS.get(last?.address ?? ''), last?.amount]
    if (!goesIn(does) || !coin || typeof amount !== 'bigint' || (came && came.coin.id !== coin))
      return undefined
    // What the pool didn't need of it came back to them.
    const units = amount - (came ? toUnits(came.amount) : 0n)
    return { ...part, into: { coin: coinNamed(coin), amount: fromUnits(units) } }
  }
  if (goesIn(does) && came) return undefined
  const gave = !goesIn(does) && went
  return { ...part, ...(gave && { gave }) }
}
const coinNamed = (id: string) => ({ id, code: id === 'native' ? 'XLM' : (id.split(':')[0] ?? id) })

const TABLES = new Set(Object.values(ROUNDS).map((x) => x.at))
const roundOf = (said: unknown): string | undefined => {
  const [coin, minutes, start] = Array.isArray(said) ? said : []
  return typeof start === 'bigint' ? roundName({ coin, minutes, start: Number(start) } as Round) : undefined
}
/** Money on a round, through a guard. The last call says which one, and which side. */
function betOn(o: Operation, me: string): Part | undefined {
  const [guard, name, , , asked] = o.parameters ?? []
  if (name?.value !== RUN || !guard || !asked) return undefined
  const calls = plain(asked.value) as { contract?: string; function?: string; args?: unknown[] }[] | undefined
  const call = Array.isArray(calls) ? calls.at(-1) : undefined
  if (!call || !TABLES.has(call.contract ?? '') || call.function !== 'bet') return undefined
  const [, said, up, down] = Array.isArray(call.args) ? call.args : []
  const round = roundOf(said)
  const { went, came, others } = netOf(o.asset_balance_changes ?? [], me)
  if (!round || !went || came || others || typeof up !== 'bigint' || typeof down !== 'bigint')
    return undefined
  const on = { side: up ? 'up' : 'down', puts: fromUnits(up || down) } as const
  return { kind: 'bet', ...went, round: { name: round, ...on }, who: contractIn(guard.value) }
}
/** What a round paid. Anybody may send it, and the contract itself says where it goes. */
function paidOut(o: Operation, me: string): Part | undefined {
  const [at, name, said] = o.parameters ?? []
  if (!at || !name || !TABLES.has(contractIn(at.value) ?? '')) return undefined
  const { went, came, others } = netOf(o.asset_balance_changes ?? [], me)
  if (!came || went || others) return undefined
  const round = plain(name.value) === 'pay' ? roundOf(plain(said?.value ?? '')) : undefined
  return { kind: 'paid-out', ...came, ...(round && { round: { name: round } }) }
}

const MARKETS = new Set(Object.values(NOETHER).flatMap((n) => [n.market, n.router]))
const ZENEXES = new Set(Object.values(ZENEX).map((z) => z.market))
const HAS_POCKETS = Object.keys(POCKETS).length > 0
const DOES: Record<string, Trade['does']> = {
  ...{ open_with_price: 'open', add_collateral: 'add' },
  ...{ close_with_price: 'close', close_partial_with_price: 'close' },
  ...{ set_stop_loss: 'set', set_take_profit: 'set', place_trailing_stop: 'set', cancel_order: 'set' },
}
/** The four things their own small contract does for them. */
const OWN: Record<string, Trade['does']> = { open: 'open', add: 'add', close: 'close', set: 'set' }
/** An order at Zenex, or one taken off. What it's for is a number in it: more is 0, less is 3, and the rest are stops. */
function orderIn(call: { function?: string; args?: unknown[] }, came: boolean): Row['trade'] | undefined {
  const [, long, kind, size, puts] = Array.isArray(call.args) ? call.args : []
  // Only what waited gives money back when it's taken off. A stop has none.
  if (call.function === 'cancel_order') return { does: came ? 'undo' : 'set', on: 'XLM' }
  if (call.function !== 'create_order' || typeof size !== 'bigint' || typeof puts !== 'bigint')
    return undefined
  const its = { on: 'XLM', long: long === true } as const
  if (kind !== 0) return { does: kind === 3 ? 'close' : 'set', ...its }
  if (!size) return { does: 'add', ...its }
  if (puts <= 0n) return undefined
  return { does: 'open', ...its, times: Math.round(Number(size) / Number(puts)), puts: fromUnits(puts) }
}
/** Into a trade, out of one, or a change to it, through a guard. */
function tradeOf(o: Operation, me: string): Part | undefined {
  const [at, name, , , asked] = o.parameters ?? []
  if (name?.value !== RUN || !at || !asked) return undefined
  const calls = plain(asked.value) as { contract?: string; function?: string; args?: unknown[] }[] | undefined
  const call = Array.isArray(calls) ? calls.at(-1) : undefined
  if (call && ZENEXES.has(call.contract ?? '')) {
    const { went, came, others } = netOf(o.asset_balance_changes ?? [], me)
    const trade = others || (went && came) ? undefined : orderIn(call, !!came)
    if (!trade) return undefined
    // The cent an order costs isn't what it was about. What a closing brings comes home by itself, a moment later.
    const moved = trade.does === 'open' || trade.does === 'add' ? went : trade.does === 'undo' ? came : {}
    const kind = trade.does === 'undo' ? 'trade-back' : 'trade'
    return { kind, ...moved, trade, who: contractIn(at.value) }
  }
  const theirs = MARKETS.has(call?.contract ?? '')
  const does = theirs ? DOES[call?.function ?? ''] : HAS_POCKETS ? OWN[call?.function ?? ''] : undefined
  if (!call || !does) return undefined
  const { went, came, others } = netOf(o.asset_balance_changes ?? [], me)
  if (others || (went && came)) return undefined
  const args = Array.isArray(call.args) ? call.args : []
  const [, first, second, third] = args
  const trade: NonNullable<Row['trade']> = { does }
  if (does === 'open') {
    // Noether is told how much, how often and which way. Our own is told which way first.
    const [puts, times, long] = theirs ? [first, second, third === 0] : [third, second, first === true]
    const on = theirs ? (args[5] as { asset?: string } | undefined)?.asset : 'XLM'
    if (typeof puts !== 'bigint' || typeof times !== 'number') return undefined
    Object.assign(trade, { long, times, puts: fromUnits(puts), ...(on && on in TRADE.coins && { on }) })
  } else if (typeof first === 'bigint' || typeof first === 'number') trade.id = String(first)
  const kind = does === 'close' ? 'trade-back' : 'trade'
  return { kind, ...(went ?? came), trade, who: contractIn(at.value) }
}
/**
 * A trade that closed by itself. The market pays the guard and somebody sends that on, or their own small contract pays
 * them straight away. Whose it was is looked at in `asTheirs`.
 */
function wentOff(o: Operation, me: string): Part | undefined {
  const [at, name] = o.parameters ?? []
  const says = at && name && plain(name.value)
  if (says !== 'home' && says !== 'press') return undefined
  const { went, came, others } = netOf(o.asset_balance_changes ?? [], me)
  if (!came || went || others) return undefined
  return { kind: 'trade-back', ...came, trade: { does: 'by-itself' }, who: contractIn(at?.value ?? '') }
}

const TAKES = new Set(Object.values(BRIDGE).map((b) => b.takes))
const GIVES = new Set(Object.values(BRIDGE).map((b) => b.gives))
/** An address out of the 32 bytes Circle writes it in. Ethereum's kind only fill the last twenty of them. */
const theirs = (hex: string, id?: OtherId) =>
  id === 'solana' ? inLetters(fromHex(hex)) : `0x${hex.slice(-40)}`

/** Dollars to another network, through a guard. Its second call says where to. */
function leftFor(o: Operation, me: string): Part | undefined {
  const [guard, name, , , asked] = o.parameters ?? []
  if (name?.value !== RUN || !guard || !asked) return undefined
  const calls = plain(asked.value) as { contract?: string; args?: unknown[] }[] | undefined
  const call = Array.isArray(calls) && calls.length === 2 ? calls[1] : undefined
  if (!call || !TAKES.has(call.contract ?? '')) return undefined
  const [, , there, to, , , fee, , words] = Array.isArray(call.args) ? call.args : []
  const { went, came, others } = netOf(o.asset_balance_changes ?? [], me)
  // Anybody's contract can be called with this, so it may hold anything at all.
  if (!went || came || others || typeof there !== 'number') return undefined
  if (typeof to !== 'string' || !/^[0-9a-f]{64}$/.test(to)) return undefined
  const id = otherBy(there)
  // Solana's side of it is only an account. Whose it is goes with it, and our guard signs for nothing else.
  const whose = id === 'solana' && typeof words === 'string' ? carriedTo(words)?.to : undefined
  const across = {
    ...(id && { id }),
    who: whose ?? theirs(to, id),
    ...(typeof fee === 'bigint' && { fee: fromUnits(fee) }),
  }
  return { kind: 'sent', ...went, across, who: contractIn(guard.value) }
}
/** Dollars from another network. Whoever brought them to their end only carried them: Circle's own words say whose they were. */
function cameFrom(o: Operation, me: string): Part | undefined {
  const [bridge, name, words] = o.parameters ?? []
  if (!bridge || !words || plain(name?.value ?? '') !== 'mint_and_forward') return undefined
  if (!GIVES.has(contractIn(bridge.value) ?? '')) return undefined
  const { went, came, others } = netOf(o.asset_balance_changes ?? [], me)
  const said = plain(words.value)
  if (!came || went || others || typeof said !== 'string') return undefined
  const id = otherBy(Number.parseInt(said.slice(8, 16), 16))
  return { kind: 'received', ...came, across: { ...(id && { id }), who: theirs(said.slice(496, 560), id) } }
}

/**
 * A swap or a loan that somebody else carried is only theirs if it went through their own guard, which takes nothing
 * without their passkey. Anyone else who took a coin and sent a speck of another back is a thief, and is named as who
 * got it. `pocket`: their own small contract for a trade, where the network has them.
 */
export const asTheirs = (rows: Row[], guard?: string, pocket?: string): Row[] =>
  rows.flatMap((r) => {
    if (r.via) {
      const { via, halfway, link, ...rest } = r
      const at = halfway?.address ?? link?.address
      // Somebody who was let in to a coin once can make it look the same. That money doesn't come back.
      return [!guard || via === guard ? { ...rest, halfway, link } : { ...rest, ...(at && { who: at }) }]
    }
    if (r.across && r.who) {
      const { who, across, ...rest } = r
      return [who === guard ? { ...rest, across } : { ...rest, who }]
    }
    if (r.kind === 'bet' && r.who) {
      const { who, round, ...rest } = r
      return [who === guard ? { ...rest, ...(round && { round }) } : { ...rest, kind: 'sent' as const, who }]
    }
    if ((r.kind === 'trade' || r.kind === 'trade-back') && r.who) {
      const { who, trade, ...rest } = r
      if (who === guard || (who === pocket && trade?.does === 'by-itself'))
        return [{ ...rest, ...(trade && { trade }) }]
      // Somebody else's contract, with the same words. Money is money, and the rest says nothing.
      if (!rest.amount) return []
      return [{ ...rest, kind: r.kind === 'trade' ? ('sent' as const) : ('received' as const), who }]
    }
    if ((r.kind !== 'swapped' && r.kind !== 'earn') || !r.who) return [r]
    const { who, gave, does, into, vault, home, also, ...rest } = r
    if (who === guard)
      return [
        {
          ...{ ...rest, ...(gave && { gave }), ...(does && { does }) },
          ...{ ...(into && { into }), ...(vault && { vault }), ...(home && { home }), ...(also && { also }) },
        },
      ]
    const out = does && goesIn(does)
    return [
      ...(gave ? [{ ...rest, kind: 'sent' as const, ...gave, who }] : []),
      { ...rest, ...(gave && { id: `${r.id}-1` }), kind: out ? 'sent' : 'received', who },
    ]
  })

/** The word "approve" and the number zero, the way Stellar writes them. Reading them needs no library. */
const APPROVE = 'AAAADwAAAAdhcHByb3ZlAA=='
const ZERO = 'AAAACgAAAAAAAAAAAAAAAAAAAAA='

function parts(o: Operation, me: string, aside: Aside): Part[] {
  if (o.type === 'create_account') {
    const coin = { id: 'native', code: 'XLM' }
    if (o.account !== me) return [{ kind: 'sent', coin, amount: o.starting_balance, who: o.account }]
    const over = toUnits(o.starting_balance ?? '0') - FINISHES
    return OURS.includes(o.funder ?? '') && over >= 0n
      ? [{ kind: 'opened', coin, amount: fromUnits(over), deposit: fromUnits(FINISHES), who: o.funder }]
      : [{ kind: 'opened', coin, amount: o.starting_balance, who: o.funder }]
  }
  if (o.type === 'account_merge') {
    const coin = { id: 'native', code: 'XLM' }
    if (o.into !== me) return [{ kind: 'sent', coin, who: o.into }]
    // The one-time address coming home. Its own row says what it was for. Money it got after that was a refund.
    const s = aside.stories.get(o.account ?? '')
    if (s && (!s.closed || s.closed === o.transaction_hash)) return []
    return [{ kind: 'received', coin, amount: aside.merged.get(o.id), who: o.account }]
  }
  if (o.type === 'invoke_host_function') {
    const used = filled(o, me)
    if (used) {
      const part = throughHelper(used, aside.stories.get(used.address))
      const via = (part.halfway || part.link?.state === 'open') && contractIn(o.parameters?.[0]?.value ?? '')
      return [{ ...part, ...(via && { via }) }]
    }
    const known =
      pooledIn(o, me) ??
      betOn(o, me) ??
      tradeOf(o, me) ??
      wentOff(o, me) ??
      paidOut(o, me) ??
      leftFor(o, me) ??
      cameFrom(o, me)
    if (known) return [known]
    const swapped = swappedIn(o.asset_balance_changes ?? [], me, o.source_account === me)
    if (swapped) return [swapped]
    const found = (o.asset_balance_changes ?? []).flatMap((m) => moved(m, me) ?? [])
    // Somebody paid a round out, and nothing of it was theirs: they lost, or had their money already.
    if (
      !found.length &&
      o.source_account !== me &&
      TABLES.has(contractIn(o.parameters?.[0]?.value ?? '') ?? '')
    )
      return []
    if (found.length) return found
    // Someone else's call that moved nothing of ours isn't part of this history.
    if (o.source_account !== me && o.asset_balance_changes?.length) return []
    const [app, name, , , amount] = o.parameters ?? []
    if (name?.value !== APPROVE) return [{ kind: 'app', who: app && contractIn(app.value) }]
    return [{ kind: amount?.value === ZERO ? 'ended' : 'allowed' }]
  }
  if (o.type === 'set_options') return [{ kind: o.master_key_weight === 0 ? 'protected' : 'security' }]
  if (o.type === 'change_trust')
    return [{ kind: Number(o.limit) === 0 ? 'coin-gone' : 'coin-added', coin: coinOf(o) }]
  if (/^manage_(sell|buy)_offer$/.test(o.type)) return [{ kind: Number(o.amount) ? 'offer' : 'offer-ended' }]
  if (o.type === 'claim_claimable_balance') return [{ kind: 'picked-up' }]
  if (o.type.startsWith('liquidity_pool_')) return [{ kind: 'pool' }]
  if (o.type.startsWith('path_payment_') && o.from === me) {
    const { source_asset_type: asset_type = '', source_asset_code, source_asset_issuer, source_amount } = o
    const went = coinOf({ asset_type, asset_code: source_asset_code, asset_issuer: source_asset_issuer })
    const gave = source_amount && { coin: went, amount: source_amount }
    if (o.to === me) return [{ kind: 'swapped', coin: coinOf(o), amount: o.amount, ...(gave && { gave }) }]
    // It changed into another coin on the way. What left here is what they paid.
    if (gave) return [{ kind: 'sent', ...gave, who: o.to }]
  }
  // Coming back from a one-time address, or the speck it had left. The payment's own row tells it.
  if (o.to === me && aside.stories.has(o.from ?? '')) return []
  const m = moved(o, me)
  if (m?.kind === 'received' && OURS.includes(o.from ?? '') && o.transaction?.memo === DEPOSIT_MEMO)
    return [{ kind: 'deposit', deposit: m.amount, who: o.from }]
  const from = o.to === me ? aside.links.get(o.from ?? '') : undefined
  // Whoever takes a link has its key, and could go on paying others from there. Only the taking came from its sender.
  if (m && o.from && from?.to === me && from.hash === o.transaction_hash)
    return [
      {
        ...{ ...m, who: from.by },
        ...(from.link && { link: { until: from.link, address: o.from, state: 'taken' as const } }),
      },
    ]
  if (m) return [m]
  // A coin's maker, or somebody who puts money aside for them, is in their history too. That's nothing they did.
  return o.source_account === me ? [{ kind: 'app' }] : []
}
/** Strangers write in here too, and anything can be in it. One line nobody thought of may never hide all the others. */
function partsOf(o: Operation, me: string, aside: Aside): Part[] {
  try {
    return parts(o, me, aside)
  } catch {
    return (o.asset_balance_changes ?? []).flatMap((m) => moved(m, me) ?? [])
  }
}

/** What a transaction with several steps was for. The first one found names the row. */
const SAYS_MOST: Row['kind'][] = [
  'protected',
  'sent',
  'back',
  'received',
  'opened',
  'deposit',
  'coin-added',
  'coin-gone',
  'security',
  'swapped',
  'earn',
  'bet',
  'paid-out',
  'trade',
  'trade-back',
  'ended',
  'allowed',
  'picked-up',
  'pool',
  'offer-ended',
  'offer',
  'app',
]

/** Only a wallet that was closed before has old renewals to clear, and closing it clears them. */
const clearsRenewals = (o: Operation) => o.signer_weight === 0 && !!o.signer_key?.startsWith('T')

export function byTransaction(operations: Operation[]): Operation[][] {
  const by = new Map<string, Operation[]>()
  for (const o of operations) by.set(o.transaction_hash, [...(by.get(o.transaction_hash) ?? []), o])
  return [...by.values()]
}

/** Newest first, as Stellar gives them. One row per transaction, or one per coin that moved in it. */
export function rowsFrom(operations: Operation[], me: string, aside = NOTHING_ASIDE): Row[] {
  return byTransaction(operations).flatMap((list) => {
    const first = list[0] as Operation
    const all = list.flatMap((o) => partsOf(o, me, aside))
    const kind = SAYS_MOST.find((k) => all.some((p) => p.kind === k))
    const { transaction: t } = first
    // Ours are only a mark to find these by.
    const memo = all.some((p) => p.link || p.kind === 'deposit') ? undefined : memoOf(first)
    const base = {
      hash: first.transaction_hash,
      at: Date.parse(first.created_at),
      ...(memo && { memo }),
      ...(kind === 'protected' && list.some(clearsRenewals) && { again: true as const }),
      ...(t && { fee: { xlm: fromUnits(BigInt(t.fee_charged)), by: t.fee_account } }),
    }
    const rows = kind === 'sent' || kind === 'received' ? all.filter((p) => p.amount) : []
    return (rows.length ? rows : all.filter((p) => p.kind === kind).slice(0, 1)).map((p, n) => ({
      ...base,
      ...(Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined)) as Part),
      id: n ? `${first.paging_token}-${n}` : first.paging_token,
    }))
  })
}
