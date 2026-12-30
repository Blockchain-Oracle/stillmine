/**
 * Our part in Up or Down. It puts the same amount on both sides of a round somebody looks at, so there's always somebody
 * to win from, and sends everybody their money once a round is decided. The contract lets anybody do the second, and it
 * only ever pays those who bet. Nothing here has to be remembered: what's open is read from Stellar when it starts.
 */
import { Operation } from '@stellar/stellar-sdk'
import { asset, readAccount, type Stellar } from '@stillmine/core/chain'
import { type NetworkId, ROUND, ROUNDS } from '@stillmine/core/config'
import { fromUnits } from '@stillmine/core/money'
import {
  closesAt,
  isAlone,
  phaseOf,
  type Round,
  readMarks,
  roundCalls,
  roundName,
} from '@stillmine/core/rounds'
import { log } from '../log.ts'
import type { Known, Table } from '../rounds/table.ts'
import { Acts } from './account.ts'
import type { RunnerKeys } from './keys.ts'

/** On each side. On Mainnet it's nobody's money but Abu's, so it's nothing until he says so. */
const SIDE: Record<NetworkId, bigint> = { testnet: 55n * ROUND.dollar, mainnet: 0n }
/** Dollars our Testnet account keeps, and what it's given when it has less than a third of that. */
const KEEPS = 3_000n * ROUND.dollar
const XLM = 10_000_000n
/** With less than this on Mainnet it's time to send it some. A round costs about 0.054. */
const LOW = 3n * XLM
/** Seconds. Too close to the end, ours would only come in when nobody can bet against it any more. */
const LATEST = 20
const DAY = 1_440
/** Seconds until something that didn't work is tried again, and then twice as long each time. */
const [AGAIN, AT_MOST] = [4, 120]
/** Seconds in which Stellar's word that somebody was paid reaches us. */
const HEARD = 30

const now = () => Date.now() / 1_000
const why = (e: unknown) => String((e as Error)?.message ?? e).slice(0, 200)

export function ourRounds(stellar: Stellar, keys: RunnerKeys, table: Table, market?: Acts) {
  const { network } = stellar
  const its = ROUNDS[network.id]
  if (!its) return undefined
  const calls = roundCalls(its.at)
  const [side, dollar] = [SIDE[network.id], its.coin]
  const us = new Acts(stellar, keys.rounds)
  /** Many rounds end in the same second, and one account sends one thing at a time. Anybody may pay a round out. */
  const hands = network.friendbot ? [us, ...keys.hands.map((k) => new Acts(stellar, k))] : [us]
  let turn = 0
  const hand = () => hands[turn++ % hands.length] as Acts

  // ---- One thing at a time for each round, and later when it fails ----------------------------------------------------
  const busy = new Set<string>()
  const later = new Map<string, { at: number; wait: number }>()
  async function once(what: string, work: () => Promise<unknown>) {
    if (busy.has(what) || (later.get(what)?.at ?? 0) > now()) return
    busy.add(what)
    try {
      await work()
      later.delete(what)
    } catch (e) {
      const wait = Math.min((later.get(what)?.wait ?? AGAIN / 2) * 2, AT_MOST)
      later.set(what, { at: now() + wait, wait })
      log('rounds-late', { network: network.id, what, wait, why: why(e) })
    } finally {
      busy.delete(what)
    }
  }

  // ---- Our own money, on Testnet ----------------------------------------------------------------------------------------
  const there = (who: Acts) =>
    readAccount(stellar, who.address).catch((e) => {
      if (/not found/i.test(why(e))) return undefined
      throw e
    })
  /** On Mainnet nobody gives anything away: it's opened with our contracts, and only lets itself hold what we keep. */
  async function ready() {
    const xlm = (await there(us))?.xlm
    if (xlm === undefined) throw new Error(`${us.address} isn’t open yet`)
    if (xlm < LOW) log('rounds-low', { network: network.id, xlm: fromUnits(xlm) })
    if ((await us.has(dollar).catch(() => undefined)) === undefined)
      await us.do([Operation.changeTrust({ asset: asset(dollar) })])
  }
  /** Makes what isn't there yet and fills up what's low. */
  async function stock() {
    if (!network.friendbot) return ready()
    if (!market) return
    for (const h of hands) {
      const xlm = (await there(h))?.xlm
      if (xlm === undefined) await h.collect(0)
      else if (xlm < 200n * XLM) await h.collect(1)
    }
    const has = await us.has(dollar).catch(() => undefined)
    if (has === undefined) await us.do([Operation.changeTrust({ asset: asset(dollar) })])
    if ((has ?? 0n) > KEEPS / 3n) return
    const amount = fromUnits(KEEPS)
    await market.do([Operation.payment({ destination: us.address, asset: asset(dollar), amount })])
    log('rounds-stock', { gave: amount })
  }

  // ---- Our amount on both sides ---------------------------------------------------------------------------------------------
  const placed = new Set<string>()
  const opens = (round: Round) => {
    const name = roundName(round)
    if (!side || placed.has(name) || table.rounds.get(name)?.all.has(us.address)) return
    if (phaseOf(round, now()) !== 'bet' || closesAt(round) - now() < LATEST) return
    return once(`open ${name}`, async () => {
      // It takes bets only while the one before it hasn't closed, and the contract says no to anything earlier.
      if (closesAt(round) - now() > round.minutes * 60) return
      await us.call(calls.bet(us.address, round, { up: side, down: side }, us.address))
      placed.add(name)
      log('round-open', { network: network.id, name })
    })
  }

  // ---- Everybody's money ------------------------------------------------------------------------------------------------------
  /** Sent, and Stellar's word of it hasn't come back yet. */
  const sent = new Map<string, number>()
  async function pays(k: Known) {
    const name = roundName(k.round)
    const wins = (b: { up: bigint; down: bigint }) => (k.went === 'down' ? b.down : b.up)
    const left = [...k.people.values()]
      .filter((b) => now() - (sent.get(`${name} ${b.who}`) ?? 0) > HEARD)
      .sort((a, b) => (wins(b) > wins(a) ? 1 : -1))
      .map((b) => b.who)
    const pay = async (some: string[]) => {
      const { hash } = await hand().call(calls.pay(k.round, some))
      for (const who of some) sent.set(`${name} ${who}`, now())
      log('round-paid', { network: network.id, name, people: some.length, hash })
    }
    const groups = Array.from({ length: Math.ceil(left.length / ROUND.paid) }, (_, i) =>
      left.slice(i * ROUND.paid, (i + 1) * ROUND.paid),
    )
    const rest: Promise<unknown>[] = []
    // The first one also decides the round, so the others wait for it.
    for (const [i, some] of groups.entries()) {
      const work = pay(some).catch(async (e) => {
        if (some.length === 1) throw e
        // Somebody in it changed something at their address at that very moment. Alone, they only hold up themselves.
        const each = await Promise.allSettled(some.map((who) => pay([who])))
        const no = each.find((r) => r.status === 'rejected')
        if (no) throw no.reason
      })
      if (i === 0) await work
      else rest.push(work)
    }
    await Promise.all(rest)
  }
  /** A day is longer than Reflector remembers, so its beginning is written down while it still does. */
  const marked = new Set<string>()
  const marks = (k: Known) => {
    const { coin, start } = k.round
    const name = roundName(k.round)
    if (k.round.minutes !== DAY || marked.has(name) || isAlone(k) || k.went) return
    if (table.price(coin, start) === undefined) return
    return once(`mark ${name}`, async () => {
      const times = [start - ROUND.step, start]
      const has = await readMarks(network, coin, times)
      for (const at of times) if (!has.some((m) => m.at === at)) await hand().call(calls.mark(coin, at))
      marked.add(name)
    })
  }

  let stocked = 0
  let ticked = 0
  return {
    address: us.address,
    /** When it last looked at everything, in milliseconds. */
    get at() {
      return ticked
    },
    /** Once a second. `wanted`: rounds that are on somebody's screen. Nothing here waits for anything. */
    tick(wanted: Iterable<Round>) {
      if (now() - stocked > 600)
        void once('stock', async () => {
          await stock()
          stocked = now()
        })
      if (stocked) for (const r of wanted) void opens(r)
      for (const k of table.due(now())) void once(`pay ${roundName(k.round)}`, () => pays(k))
      for (const k of table.rounds.values()) void marks(k)
      for (const [name, at] of sent) if (now() - at > 600) sent.delete(name)
      ticked = Date.now()
    },
  }
}
