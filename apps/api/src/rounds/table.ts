/**
 * Rounds as Stellar's own events tell them: who is in, how much is on each side, what decided it and who has their money.
 * Both of our programs keep one, made from the same events in the same order.
 */
import type { NetworkId, RoundCoin } from '@stillmine/core/config'
import { ROUND } from '@stillmine/core/config'
import {
  closesAt,
  endsAt,
  isAlone,
  isRound,
  type Round,
  roundName,
  type Sides,
  type Went,
} from '@stillmine/core/rounds/check'
import type { RoundNow } from '@stillmine/core/rounds/live'

/** Somebody in a round: their guard bet, and `to` is where it's paid. */
export interface Bettor extends Sides {
  who: string
  to: string
}
export interface Known extends Sides {
  round: Round
  /** Those who aren't paid yet. */
  people: Map<string, Bettor>
  /** Everybody who was in, also when they have their money. */
  all: Map<string, Bettor>
  went?: Went
}
export type Heard =
  | { type: 'bet'; round: Round; who: string; to: string; up: string; down: string; pot: [string, string] }
  | { type: 'ended'; round: Round; went: Went }
  | { type: 'paid'; round: Round; who: string; got: string; went: Went; hash: string }
  /** Reflector's price of a moment, in dollars. */
  | { type: 'price'; coin: RoundCoin; at: number; usd: number }

/** A day's round is bet on up to a day before it starts, and Reflector's prices of its start are needed at its end. */
export const KEPT = 3 * 86_400
const FACES = 5

export class Table {
  readonly network: NetworkId
  readonly rounds = new Map<string, Known>()
  private readonly prices = new Map<string, number>()
  constructor(network: NetworkId) {
    this.network = network
  }

  /** What Reflector said it cost at that moment. */
  price = (coin: string, at: number) => this.prices.get(`${coin} ${at}`)

  /** The rounds it changed. */
  hear(h: Heard): string[] {
    if (h.type === 'price') {
      this.prices.set(`${h.coin} ${h.at}`, h.usd)
      return [...this.rounds.values()]
        .filter((k) => k.round.coin === h.coin && (k.round.start === h.at || endsAt(k.round) === h.at))
        .map((k) => roundName(k.round))
    }
    const name = roundName(h.round)
    const k = this.rounds.get(name) ?? {
      ...{ round: h.round, up: 0n, down: 0n },
      ...{ people: new Map<string, Bettor>(), all: new Map<string, Bettor>() },
    }
    this.rounds.set(name, k)
    if (h.type === 'bet') {
      const one = { who: h.who, to: h.to, up: BigInt(h.up), down: BigInt(h.down) }
      k.people.set(h.who, one)
      k.all.set(h.who, one)
      k.up = BigInt(h.pot[0])
      k.down = BigInt(h.pot[1])
    } else {
      k.went = h.went
      if (h.type === 'paid') k.people.delete(h.who)
    }
    return [name]
  }

  /** What a page is told of a round. One nobody has bet on is empty. */
  now(round: Round): RoundNow {
    const k = this.rounds.get(roundName(round))
    const theirs = [...(k?.all.values() ?? [])]
      .filter((b) => b.who !== ROUND.house)
      .sort((a, b) => (b.up + b.down > a.up + a.down ? 1 : -1))
    const ours = k?.all.get(ROUND.house)
    const [from, to] = [this.price(round.coin, round.start), this.price(round.coin, endsAt(round))]
    return {
      ...{ name: roundName(round), up: `${k?.up ?? 0n}`, down: `${k?.down ?? 0n}`, many: theirs.length },
      faces: theirs.slice(0, FACES).map((b) => b.to),
      // The same on both.
      ...(ours && { ours: `${ours.up}` }),
      ...(from !== undefined && { from }),
      ...(to !== undefined && { to }),
      ...(k?.went && { went: k.went }),
    }
  }

  /** Those whose money can go out now: it's decided, or can be. A price that's this late may never come. */
  due(now: number): Known[] {
    const isOver = ({ round }: Known) =>
      now >= endsAt(round) &&
      (this.price(round.coin, endsAt(round)) !== undefined || now > endsAt(round) + ROUND.step)
    return [...this.rounds.values()].filter(
      (k) =>
        k.people.size > 0 && (k.went !== undefined || (isAlone(k) ? now >= closesAt(k.round) : isOver(k))),
    )
  }

  clear() {
    this.rounds.clear()
    this.prices.clear()
  }
  tidy(now: number) {
    for (const [name, k] of this.rounds)
      if (!k.people.size && endsAt(k.round) < now - KEPT) this.rounds.delete(name)
    for (const at of this.prices.keys()) if (Number(at.split(' ')[1]) < now - KEPT) this.prices.delete(at)
  }
}

/** The contract's way of writing a round. */
export function roundOf(said: unknown): Round | undefined {
  if (!Array.isArray(said)) return undefined
  const round = { coin: String(said[0]), minutes: Number(said[1]), start: Number(said[2]) } as Round
  return isRound(round) ? round : undefined
}
