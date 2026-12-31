/**
 * The life of anything the wallet does with money, from the moment it's approved until Stellar has decided. One set
 * of rules for every action on every surface. No network, no clock and no screen in here: only what may follow what.
 *
 *   handing → waiting → checking → done
 *                                → failed
 *
 * Two rules carry the weight. "It happened" beats everything, even an earlier "failed". "It didn't happen" is only
 * believed for good from Stellar itself, after every approval given for the action has ended. An earlier no stands until
 * then, and is looked at once more.
 */
import {
  atMinute,
  HELPER,
  type NetworkId,
  type OtherId,
  TIME,
  type TradeCoin,
  type VaultId,
} from '../config/index.ts'
import type { Round, Side } from '../rounds/check.ts'

/** How anyone can find out whether it happened, asking only Stellar. */
export type Proof =
  /** The guard writes down each action number it has carried out. */
  | { by: 'mark'; guard: string; made: number; random: string; until: number }
  /** Stellar writes down each approval it has accepted. For the few calls that carry no number. */
  | { by: 'approval'; who: string; nonce: string; until: number }

/** What an exchange needs to know whose money it is. A hash is 64 letters of hex. */
export interface Memo {
  kind: 'id' | 'text' | 'hash'
  value: string
}

/** What a one-time address does with the money: pay who it's for, or give it back. */
export type Way = 'finish' | 'back'

/**
 * Our payments can't carry a memo. So the money goes to a one-time address first, and that one pays the exchange and
 * closes. Everything it will ever do was signed before the money left: one paper for each block it could arrive in.
 */
export interface Onward {
  helper: string
  /** "native", or "CODE:ISSUER". */
  coin: string
  amount: string
  to: string
  memo?: Memo
  /** The first paper is for this block. */
  from: number
  /** Signatures only, in base64. Whoever holds them writes the papers itself, so nothing can hide in one. */
  papers: Partial<Record<Way | 'pay' | 'give', string[]>>
  /** The action's number is public once it lands. Whoever wants to choose for this one has to know this too. */
  word: string
}

/**
 * Money by link. It waits at a one-time address, and whoever has the link has its key. These only bring it home, and
 * not before its minute: whoever holds them can do nothing else with it.
 */
export interface ByLink {
  helper: string
  coin: string
  amount: string
  /** The minute it goes back, counted as in `LINK`. */
  until: number
  /** The block it was signed in. Every paper's number is above any block the money could land in. */
  from: number
  /** Signatures only, like an exchange payment's. `give` leaves the address open, for when a speck was sent there. */
  papers: { back: string[]; give?: string[] }
}

/** What our server is asked to carry. It holds a finished approval, so carrying it twice changes nothing. */
export interface Job {
  id: string
  network: NetworkId
  /** The call, then the approvals for it, as Stellar's own bytes in base64. */
  call: string
  approvals: string[]
  proof: Proof
  onward?: Onward
  link?: ByLink
}

/** What the person asked for, in the words a row and a receipt need. Amounts are in the coin's smallest unit. */
export interface Send {
  kind: 'send'
  coin: { id: string; code: string }
  amount: string
  to: string
  /** The address is new, and this payment opens it. */
  opens?: boolean
  memo?: Memo
  /** By link, and the minute it goes back. `to` is empty until it's approved. Then it's the link's own address. */
  link?: number
}
/** One collectible. */
export interface Item {
  collection: string
  /** Its number, in Stellar's own bytes. */
  id: string
  /** The same, as people read it. */
  number: string
  name?: string
  /** The guard has it itself. Missing: it's at their own address. */
  held?: 'guard'
}
/** Handing over a collectible. */
export interface Give {
  kind: 'give'
  item: Item
  to: string
}
/** One coin for another. */
export interface Swap {
  kind: 'swap'
  /** What they give. */
  coin: { id: string; code: string }
  amount: string
  into: { id: string; code: string }
  /** What they get when the price stays as it is, and the least it may be. For less, nothing happens. */
  gets: string
  least: string
  /** How far that is below, in hundredths of a percent. */
  moves: number
  /** The pools it goes through, as the exchange wrote them down, in Stellar's own bytes. */
  route: string
  /**
   * They said how much they get, and not how much they give. `gets` and `least` are that number then, `amount` is the
   * most it may cost, and what isn't needed comes back in the same moment. This is what it takes as the price stands.
   */
  costs?: string
}
/** Lending to the pool, or borrowing from it. */
export interface Earn {
  kind: 'earn'
  /** `put-down` and `take-back` are what stands behind a loan. `collect` is what the pool pays on top. */
  does: 'lend' | 'take-out' | 'borrow' | 'pay-back' | 'put-down' | 'take-back' | 'collect'
  /** The money that moves. */
  coin: { id: string; code: string }
  amount: string
  /** Put down in the same moment, so that this much can be borrowed. */
  down?: {
    coin: { id: string; code: string }
    amount: string
    /** How many times they wanted it covered. Only for another try. */
    covers?: number
  }
  /**
   * With all of a loan paid back, what stood behind it comes home in the same step. `amount` is the least of it, and
   * `gets` what it should be: it earned something there, so it's a little more every second.
   */
  home?: { coin: { id: string; code: string }; amount: string; gets?: string }
  /** Everything there is. It grows by the second, so the exact amount is only known afterwards. */
  all?: boolean
  /** Which rewards are collected, by the pool's own numbers. */
  ids?: number[]
  /** Another coin of theirs, which becomes the pool's on its way in, in the same step. */
  pays?: Pays
  /** What stands behind their loan is being sold right now, and this calls that off in the same step. */
  frees?: true
  /**
   * A vault instead of the pool, by our own name for it. All of it comes out as `shares`, because they don't grow. The
   * traders' pot counts in shares both ways: the least of them for what goes in, and so many for what comes out.
   */
  vault?: VaultId
  shares?: string
  /** What comes out as it stands, where that moves with prices. `amount` is the least it may be then. */
  gets?: string
}
export interface Pays {
  coin: { id: string; code: string }
  /** The most of it that goes. What isn't needed comes back in the same moment. */
  amount: string
  /** The exchange's own way there, what it costs, and how far that may move, in hundredths of a percent. */
  route: string
  costs: string
  moves: number
  /** What they have of the needed coin itself goes in too, and this one only makes up what's missing. */
  own?: string
}
/** Dollars to another network. */
export interface Out {
  kind: 'out'
  coin: { id: string; code: string }
  /** What leaves. `fee` of it pays for getting there, exactly, and the rest arrives. */
  amount: string
  fee: string
  there: OtherId
  /** An address on that network, the way it writes them. */
  to: string
  /** Their account for dollars there is opened on the way. The fee has that in it. Only Solana has such accounts. */
  opens?: true
}
/** Money on one side of a round of Up or Down. */
export interface Bet {
  kind: 'bet'
  /** What they pay with, and the most of it that goes. What isn't needed comes back in the same moment. */
  coin: { id: string; code: string }
  amount: string
  round: Round
  side: Side
  /** What it puts on that side: dollars, whatever they pay with. */
  puts: string
  /** Paid with another coin: the way to those dollars, what they cost as the price stands, and how far it may move. */
  way?: { route: string; costs: string; moves: number }
}
/** Long or short on a coin's price. Dollars and prices have seven places here, in whole units. */
export interface Trade {
  kind: 'trade'
  /** `undo`: takes back what waits at Zenex and was never filled. */
  does: 'open' | 'add' | 'close' | 'set' | 'undo'
  /** Whose market it is: Noether's, Zenex's, or Blend's loan through a small contract of ours that belongs to them alone. */
  by: 'noether' | 'zenex' | 'blend'
  on: TradeCoin
  long: boolean
  times: number
  /** The market's own number for it, and which version of it this approval is about. Nothing until it's open. */
  id?: string
  version?: number
  /** Opening or adding: what they pay with, and the most of it that goes. Closing: the dollars that come back, about. */
  coin: { id: string; code: string }
  amount: string
  /** Dollars it puts in, whatever they pay with. */
  puts?: string
  /** Paid with another coin: the way to those dollars, what they cost as the price stands, and how far it may move. */
  way?: { route: string; costs: string; moves: number }
  /** The coin's price when they looked, and the worst this approval takes. */
  price?: string
  worst?: string
  /** What at least has to be behind it once it's open, or come back when it closes. */
  least?: string
  /** Closing: this many hundredths. `size`: Noether and Zenex want it in dollars of what the trade is about. */
  part?: number
  size?: string
  /** Closing a part at Zenex: the dollars that come out of what was put in. What it won comes on top. */
  frees?: string
  /** The last block in which Zenex may fill it. */
  until?: number
  /** Brought for a moment, because it's so far down that it can't pay for itself. Dollars, and Lumens for a short. */
  brings?: string
  /** Where it closes by itself from now on. '0' takes it off, and but for Blend what isn't named stays as it is. */
  stop?: string
  profit?: string
  /** The stop goes along behind the price, this many hundredths of a percent away. */
  follow?: number
  /** What the market has to take off for that. */
  off?: string[]
  /** Their own small contract is made on the way. */
  first?: true
}
export type What = Send | Give | Swap | Earn | Out | Bet | Trade

/** What's left of it on the other network, once getting there is paid for. */
export const whatLands = (w: Out) => `${BigInt(w.amount) - BigInt(w.fee)}`

/** Who gets it. Nobody, for a swap, in the pool or in a round. */
export const paidTo = (w: What): string => ('to' in w ? w.to : '')

/** It goes to a one-time address first: it has a memo, an address with a number inside, or it's sent by link. */
export const needsHelper = (w: Pick<Send, 'to' | 'memo' | 'link'> | Exclude<What, Send>): boolean =>
  'to' in w && !('item' in w || 'there' in w) && (!!w.link || !!w.memo || w.to.startsWith('M'))

/** Why it was refused. `code` picks the words, `detail` keeps Stellar's own for "See details". */
export interface Reason {
  code: ReasonCode
  detail?: string
}
export type ReasonCode =
  | 'too-little'
  | 'opens-with-more'
  | 'not-accepted'
  | 'blocked'
  /** Its maker decides who may hold it, and a one-time address was never asked about. */
  | 'each-holder'
  | 'too-old'
  | 'not-allowed'
  | 'key-removed'
  | 'renew'
  /** It would bring less than the least they said yes to. */
  | 'price-moved'
  /** Nobody trades these two right now, or not that much. */
  | 'no-route'
  /** The pool takes nothing in, or lends nothing out, right now. */
  | 'pool-closed'
  /** So much is lent out already that it lends no more, or can't give that much back yet. */
  | 'pool-full'
  /** They put money in a moment ago, and it gives nothing back so soon. */
  | 'too-soon'
  /** What they put down doesn't cover it. */
  | 'too-much'
  /** The pool has no price, or one we don't trust. */
  | 'no-price'
  /** What they put down is being sold at this moment. */
  | 'being-sold'
  /** Another one of theirs is on its way to the pool, and changes what this one would do. */
  | 'one-first'
  /** Circle isn't moving dollars to that network right now. */
  | 'way-closed'
  /** Betting on that round has closed. The next one is open. */
  | 'round-closed'
  /** More than one person may put into one round, or into so many at once. */
  | 'round-most'
  /** The public price is late, or just moved as far as it can at once. Nobody bets until it's steady again. */
  | 'round-waits'
  /** Its market is paused, or this coin is. */
  | 'market-paused'
  /** The coin moved so far in the last minutes that its market opens nothing new. */
  | 'market-fast'
  /** So much is open there already that it takes no more. */
  | 'market-full'
  /** The signed price got too old while they approved. */
  | 'price-old'
  /** One the other way is open on this coin, or one at all where there can only be one. */
  | 'trade-open'
  /** It's closed or changed since they looked. */
  | 'trade-gone'
  /** Less than it takes to open, or less than has to stay in. */
  | 'trade-small'
  /** The price is past it already, or it's too near the end. */
  | 'stop-wrong'
  /** Zenex closes nothing in the first half minute. */
  | 'trade-locked'
  /** It can't pay for its own loan anymore. A few dollars have to be brought along. */
  | 'bring-money'
  | 'busy'
  | 'limit'
  /** Stellar asked for more than the person did. We stop before the passkey. */
  | 'unexpected'
  | 'other'

export interface Balance {
  /** "native", or "CODE:ISSUER". */
  id: string
  /** Smallest units. */
  units: string
}

export interface Ending {
  block: number
  /** Its public record. */
  hash?: string
  /** What the address held right after, read from that same block. */
  balances?: Balance[]
  /** What a swap really brought, in smallest units. */
  got?: string
  /** What came back of the most it could have cost. */
  spare?: string
  /** Where it arrived on another network: its record there. */
  there?: string
}

export interface Action {
  /** The action's own number. The same on every try, and the guard accepts it once. */
  id: string
  network: NetworkId
  owner: string
  what: What
  /** The latest try. */
  job: Job
  /** The last block in which any approval ever given for this action could be used. */
  until: number
  /** When it was first approved, and when the present step began. */
  at: number
  since: number
  /** `halfway`: at the one-time address, on its way to the exchange or back. Or between two networks. */
  state: 'handing' | 'waiting' | 'checking' | 'halfway' | 'done' | 'failed'
  /** Our server has passed it to Stellar. */
  sent?: string
  /** Somebody said no. Not final until the state says failed. */
  no?: Reason
  /** Refused by our server's last check, so it never reached Stellar. */
  early?: boolean
  /** Someone said it was already carried out. It's never called failed after that, only looked up. */
  already?: boolean
  /** Failed, and every approval has ended too: nothing can change it anymore. */
  final?: boolean
  /** When it reached the one-time address, or left Stellar. */
  mid?: Ending
  /** The exchange wouldn't take it. Nothing is lost: it waits for a choice, and goes home after an hour. */
  stuck?: Reason
  /** What the person chose then. */
  way?: Way
  /** No paper signed ahead can work anymore. The passkey still can. */
  byHand?: boolean
  /** It ended back where it came from. */
  back?: boolean
  /** A swap, or anything else with a price, that was tried before at another one, or of something else. Only Stellar's own record says which one happened. */
  tried?: boolean
  /** Sent by link, and nothing is left there: it was taken, or it came home. */
  emptied?: 'back' | 'taken' | 'gone'
  end?: Ending
}

export type Event =
  /** Our server has written it down. Closing the wallet changes nothing from here. */
  | { type: 'taken' }
  | { type: 'sent'; hash: string }
  | ({ type: 'happened' } & Ending)
  /** The one-time address paid who it was for, or gave it back, and closed. */
  | ({
      type: 'ended'
      way: Way /** Another try of the same number is the one that happened. */
      was?: Out
    } & Partial<Ending>)
  | { type: 'stuck'; reason: Reason; byHand?: boolean }
  /** Nothing is behind its link any more. */
  | { type: 'emptied'; how: 'back' | 'taken' | 'gone' }
  | { type: 'chosen'; way: Way }
  /** `public`: it was in a block, so anyone could send the same approval again until it ends. */
  | { type: 'refused'; reason: Reason; public: boolean }
  /** The guard says this number was already carried out: it paid. The wallet goes to look it up. */
  | { type: 'already' }
  /** Stellar itself: not carried out so far. `over`: every approval has ended, so it never will be. */
  | { type: 'not-seen'; over: boolean }

export function begin(p: Pick<Action, 'network' | 'owner' | 'what' | 'job'>, now: number): Action {
  const { network, owner, what, job } = p
  return {
    id: job.id,
    network,
    owner,
    what,
    job,
    until: job.proof.until,
    at: now,
    since: now,
    state: 'handing',
  }
}

/** Another try of the same action. The same number, so the first try and this one can't both pay. */
export function again(a: Action, job: Job, now: number): Action {
  if (job.id !== a.id) throw new Error('Another try must keep the action’s number')
  if (a.state !== 'failed') throw new Error('Only something that failed can be tried again')
  const until = Math.max(a.until, job.proof.until)
  if (isPriced(a.what)) return { ...begin({ ...a, job }, now), until, tried: true }
  return { ...begin({ ...a, job }, now), at: a.at, until }
}

/** Stellar having it isn't the end: it still has to reach an exchange, or another network. */
export const goesFurther = (a: Pick<Action, 'job' | 'what'>) => !!a.job.onward || a.what.kind === 'out'

export const isRunning = (a: Action) => a.state !== 'done' && a.state !== 'failed'

/** The one-time addresses this wallet's own payments went through. What comes from one is their own money, not a gift. */
export const oneTimeOf = (actions: readonly Action[]): ReadonlySet<string> =>
  new Set(actions.flatMap((a) => a.job.onward?.helper ?? a.job.link?.helper ?? []))

/** Our server said it never sent this. Believed, but looked at once more when the approval has ended. */
export const needsLastLook = (a: Action) => a.state === 'failed' && !a.final
/**
 * A swap that stopped, while its approval could still be used by whoever has it. The next swap takes its number,
 * whatever its coins are and wherever it's started from, so only one of the two can ever happen. The same goes for
 * lending, borrowing, betting, going long or short and taking dollars to another network. `id`: the one they're trying again. With two of them, that's whose number it takes.
 */
export function openLike(actions: readonly Action[], kind: What['kind'], id?: string): Action | undefined {
  const open = actions.filter((a) => a.what.kind === kind && needsLastLook(a))
  return open.find((a) => a.id === id) ?? open[0]
}
/** Its next try may be of something else. What such a try gave and got is only known from Stellar's own record. */
export const mayChange = (w: What) =>
  w.kind === 'swap' || w.kind === 'earn' || w.kind === 'bet' || w.kind === 'trade'
/** What it costs or brings is asked anew for each try, so nobody signs an old price. */
export const isPriced = (w: What) => mayChange(w) || w.kind === 'out'

/** Our server brings money home when its link's date comes. This long after it, the sender's own device does. */
const GRACE = 5 * 60_000
export const isDue = (a: Action, now = Date.now()) =>
  !!a.job.link && !a.emptied && a.state === 'done' && now > atMinute(a.job.link.until) + GRACE

export function after(a: Action, e: Event, now: number): Action {
  if (goesFurther(a) && a.state !== 'done') {
    const step = onward(a, e, now)
    if (step) return step
  }
  if (e.type === 'emptied') return a.job.link && !a.emptied ? { ...a, emptied: e.how } : a
  if (e.type === 'ended' || e.type === 'stuck' || e.type === 'chosen') return a
  if (e.type === 'happened') {
    const { type: _, ...found } = e
    // Stellar's mark gives the block, our server the balances and the record. Whichever comes second fills in.
    const end = { ...a.end, ...definite(found) } as Ending
    const { no: _no, early: _early, final: _final, ...rest } = a
    return a.state === 'done' ? { ...a, end } : { ...rest, state: 'done', since: now, end }
  }
  if (needsLastLook(a) && e.type === 'not-seen' && e.over) return { ...a, final: true }
  // Heard while trying a failed one again: the first try did pay. Open again, until Stellar shows it.
  if (a.state === 'failed' && e.type === 'already') {
    const { final: _final, early: _early, ...rest } = a
    return { ...rest, state: 'checking', since: now, already: true }
  }
  if (!isRunning(a)) return a
  const checking = { state: 'checking', since: a.state === 'checking' ? a.since : now } as const
  switch (e.type) {
    case 'taken':
      return a.state === 'handing' ? { ...a, state: 'waiting', since: now } : a
    case 'sent':
      // Sent again as a new transaction: the wait began with the first one.
      if (a.sent) return a.sent === e.hash ? a : { ...a, sent: e.hash }
      return { ...a, state: a.state === 'handing' ? 'waiting' : a.state, sent: e.hash, since: now }
    case 'already':
      return { ...a, ...checking, already: true }
    case 'refused':
      return { ...a, ...checking, no: e.reason, early: !e.public && !a.sent }
    case 'not-seen':
      if (a.already) return a
      if (e.over) return { ...a, state: 'failed', since: now, final: true }
      // Never sent, and Stellar hasn't seen it: nobody else has the approval.
      return a.early ? { ...a, state: 'failed', since: now } : a
  }
}

/** The second half of a payment through a one-time address, or to another network. Nothing when the ordinary rules apply. */
function onward(a: Action, e: Event, now: number): Action | undefined {
  const { no: _no, early: _early, final: _final, stuck, ...rest } = a
  if (e.type === 'ended') {
    const { type: _, way, was, ...found } = e
    // Between networks, its place on Stellar is where it left. That's the record their history has.
    const end = { block: 0, ...(!a.job.onward && a.mid), ...definite(found) } as Ending
    // Why it came back is what they need to know before they try again.
    const back = way === 'back' && { back: true, ...(stuck && { no: stuck }) }
    return { ...rest, ...(was && { what: was }), state: 'done', since: now, end, ...back }
  }
  const here = a.state === 'halfway'
  if (e.type === 'happened') {
    const { type: _, ...found } = e
    const mid = { ...a.mid, ...definite(found) } as Ending
    if (!here) return { ...rest, state: 'halfway', since: now, mid }
    return JSON.stringify(mid) === JSON.stringify(a.mid) ? a : { ...a, mid }
  }
  if (e.type === 'stuck') {
    // An answer from before the person chose changes nothing.
    if (!e.byHand && (stuck || (here && a.way === 'back'))) return a
    if (a.byHand) return a
    const { way: _, ...undecided } = rest
    return { ...undecided, state: 'halfway', since: now, stuck: e.reason, ...(e.byHand && { byHand: true }) }
  }
  if (e.type === 'chosen') return here && !a.byHand ? { ...rest, since: now, way: e.way } : a
  return here ? a : undefined
}

/** Whether its money goes to the pool, or comes from it. */
export const goesIn = (does: Earn['does']) => does === 'lend' || does === 'put-down' || does === 'pay-back'
/** What a swap takes from them. Until it's over, one that says how much they get is told by its price. */
export const gave = (w: Swap, end?: Pick<Ending, 'spare'>): bigint =>
  w.costs === undefined
    ? BigInt(w.amount)
    : end?.spare === undefined
      ? BigInt(w.costs)
      : BigInt(w.amount) - BigInt(end.spare)
/** What really moved. All of a loan is paid back with a speck too much, and that speck is what they `got`. */
export const moved = (w: Earn, got?: string): bigint =>
  goesIn(w.does) ? BigInt(w.amount) - BigInt(got ?? 0) : BigInt(got ?? w.gets ?? w.amount)
/** What a bet or a trade takes from them, in the coin they paid with. Until it's over that's told by its price. */
export const spent = (w: Bet | Trade, end?: Pick<Ending, 'spare'>): bigint =>
  !w.way
    ? BigInt(w.amount)
    : end?.spare === undefined
      ? BigInt(w.way.costs)
      : BigInt(w.amount) - BigInt(end.spare)
/** What stood behind a loan came back with what wasn't needed, when that's the same coin. */
export const cameHome = ({ home }: Earn, coin: string) =>
  home?.coin.id === coin ? BigInt(home.gets ?? home.amount) : 0n
/** What leaves their wallet for the pool, in the coin it leaves in. */
export const paidIn = (w: Earn, end?: Pick<Ending, 'got' | 'spare'>) =>
  w.pays
    ? {
        coin: w.pays.coin,
        units:
          end?.spare === undefined
            ? BigInt(w.pays.costs)
            : BigInt(w.pays.amount) - BigInt(end.spare) + cameHome(w, w.pays.coin.id),
      }
    : { coin: w.coin, units: moved(w, end?.got) }
const putIn = (w: Earn, coin: string): bigint => {
  const goes = w.pays ?? w
  return (
    (goesIn(w.does) && goes.coin.id === coin ? BigInt(goes.amount) : 0n) +
    (w.pays?.own && w.coin.id === coin ? BigInt(w.pays.own) : 0n) +
    (w.down?.coin.id === coin ? BigInt(w.down.amount) : 0n)
  )
}

/** Money comes out of the market with these, and none goes in. */
const closes = (w: What): w is Trade => w.kind === 'trade' && (w.does === 'close' || w.does === 'undo')
/** Closing brings money back. All it takes is what it's lent for that one step: dollars for a long, Lumens for a short. */
const brought = (w: Trade, coin: string): bigint =>
  coin === (w.long ? w.coin.id : 'native') ? BigInt(w.brings ?? 0) : 0n

/** What it will take of a coin when it lands, in smallest units. After that the balance itself shows it. */
export function takes(a: Action, coin: string): bigint {
  if (!isRunning(a) || a.state === 'halfway') return 0n
  const { what } = a
  if (what.kind === 'give') return 0n
  if (what.kind === 'earn') return putIn(what, coin)
  if (closes(what)) return brought(what, coin)
  const money = what.coin.id === coin ? BigInt(what.amount) : 0n
  return coin === 'native' && what.kind === 'send' ? money + keepsFor(what) : money
}
/** The part of that which is only borrowed. */
export function lends(a: Action, coin: string): bigint {
  if (!isRunning(a) || a.state === 'halfway') return 0n
  if (closes(a.what)) return brought(a.what, coin)
  return coin === 'native' && a.what.kind === 'send' ? keepsFor(a.what) : 0n
}
/** XLM the one-time address borrows. All of it comes home. */
export const keepsFor = (w: Send): bigint => (needsHelper(w) ? keeps(w.coin.id, w.link) : 0n)
/** The bit of XLM a one-time address gets. For a link, its date is in there too. */
export const keeps = (coin: string, until = 0): bigint =>
  (coin === 'native' ? HELPER.xlm : HELPER.coin) + BigInt(until)

const definite = <T extends object>(o: T) =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>

/** What the person sees right now. Time only changes the words, never what's true. */
export type Look =
  | 'handing'
  | 'offline'
  /** Approved, but our server hasn't answered. It's only on this device, so closing isn't safe to promise. */
  | 'unsent'
  /** Our server has it, but this device is offline and can't hear how it went. */
  | 'away'
  | 'waiting'
  | 'confirming'
  | 'slow'
  | 'still'
  /** At the one-time address, on its way to the exchange or back. Or between two networks. */
  | 'passing'
  /** The exchange wouldn't take it. Their choice. */
  | 'stuck'
  | 'done'
  | 'failed'

export function look(a: Action, now: number, online = true): Look {
  if (a.state === 'done' || a.state === 'failed') return a.state
  const waited = now - a.since
  if (a.state === 'halfway') return a.stuck ? 'stuck' : waited >= TIME.still ? 'still' : 'passing'
  if (a.state === 'handing') return !online ? 'offline' : waited >= TIME.slow ? 'unsent' : 'handing'
  if (a.state === 'checking' && !a.early) return 'still'
  if (!online) return 'away'
  if (waited >= TIME.still) return 'still'
  if (waited >= TIME.slow) return 'slow'
  return a.sent ? 'confirming' : 'waiting'
}

/** Our server has it, so it carries on by itself. */
export const canClose = (a: Action) => a.state !== 'handing'

/** These can pass by themselves. For any other reason the same payment would be refused again. */
const MAY_PASS: readonly ReasonCode[] = ['busy', 'limit', 'too-old', 'other']
/** Beside a limit that only a new day lifts. */
export const TODAY = 'Enough for today'
/** Beside a refusal that's only about our own money: this one costs more than we pay for. */
export const TOO_DEAR = 'Costs too much'
const DAY = 86_400_000
/** The person can fix these by changing the payment. */
const CHANGES: readonly ReasonCode[] = [
  'too-little',
  'opens-with-more',
  'not-accepted',
  'blocked',
  'each-holder',
]

/** Nothing about a swap that they could change would help with these. */
const STAYS: readonly ReasonCode[] = ['key-removed', 'renew', 'not-allowed', 'unexpected']

/** Why it failed. With no reason given, nobody carried it in time. */
export const whyFailed = (a: Action): ReasonCode => a.no?.code ?? 'too-old'

/**
 * What to offer after a failure. Trying again keeps the number, so it's only offered well inside the time the guard
 * still knows it. Later the same payment is a new one, and so is a changed one. Neither is offered while the first can
 * still land: only our server says it never sent that, and if it lied, both would be paid.
 *
 * A swap always gets a new price. That one may differ from the first and still keeps its number (`openLike`), so it's
 * offered at once.
 */
export function wayOn(a: Action, now: number): 'retry' | 'again' | 'change' | 'price' | undefined {
  if (a.state !== 'failed') return undefined
  const why = whyFailed(a)
  if (a.no?.detail === TODAY && now - a.at < DAY) return undefined
  if (isPriced(a.what)) return STAYS.includes(why) ? undefined : 'price'
  if (MAY_PASS.includes(why) && now - a.at < TIME.retry) return 'retry'
  if (!a.final) return undefined
  return MAY_PASS.includes(why) ? 'again' : CHANGES.includes(why) ? 'change' : undefined
}

/** It can be changed, but not yet. */
export const changesSoon = (a: Action) => needsLastLook(a) && CHANGES.includes(whyFailed(a))
