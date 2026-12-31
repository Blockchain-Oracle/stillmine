/** How a round stands at one moment, for everything on its page that says so: the sentence, the ring and the tickets. */
import { t } from '@lingui/core/macro'
import {
  type Ahead,
  endsAt,
  type Phase,
  type Point,
  type Round,
  type Side,
} from '@stillmine/core/rounds/check'
import { priceRoom } from '@stillmine/core/rounds/live'
import { aheadIn, phaseOf, wouldEnd } from '@stillmine/core/rounds/turns'
import { useEffect, useRef, useState } from 'react'
import { useOnline } from '../../data.tsx'
import { useAroundWallet } from '../bindings.tsx'
import { type RoundIs, useLine, useStopped } from './asks.ts'
import { useClock, useWhen } from './clock.ts'
import { clockAt, dayAt, secondAt } from './written.ts'

/** Less than this part of its price between them, and nobody should guess who won. */
const HARDLY = 2e-5
/** Seconds after which money that's still in it isn't on its way out anymore. */
const PAYS = 600

export interface Stands {
  now: number
  phase: Phase
  /** What it costs now or, once the time is up, the average that counts. */
  usd: number | undefined
  ahead: Ahead | undefined
  /** Both public prices are there. */
  ended: boolean
  /** Which way it went, and how far. */
  went: Side | undefined
  by: number
  /** The winners' money is on its way. */
  pays: boolean
  /** The device has no connection. */
  offline: boolean
  /** No price comes anymore, since then. 0: none ever came. */
  stopped: number | undefined
  /** When the last price came. */
  last: number | undefined
}

export function useStands(r: Round, is: RoundIs): Stands {
  const line = useLine(r.coin)
  const now = useClock()
  const online = useOnline()
  const stopped = useStopped(r.coin)
  return { ...standsAt(r, is, line?.points, now), offline: !online, stopped }
}

/** Something that follows from how it stands. Whoever asks is only drawn again when it's another one. */
export function useStandsWhen<T extends string>(r: Round, is: RoundIs, read: (s: Stands) => T): T {
  const { wallet } = useAroundWallet()
  const says = () => read(standsAt(r, is, wallet.rooms.price(r.coin)?.points, wallet.rooms.now()))
  const now = useRef(says)
  now.current = says
  const [, set] = useState<T>()
  useEffect(() => wallet.rooms.enter(priceRoom(r.coin), () => set(now.current())), [wallet, r.coin])
  return useWhen(says)
}

const NONE: readonly Point[] = []
export function standsAt(
  r: Round,
  is: Pick<RoundIs, 'from' | 'to' | 'went' | 'up' | 'down'>,
  points: readonly Point[] = NONE,
  now: number,
): Stands {
  const phase = phaseOf(r, now)
  const { from, to } = is
  const [ended, late] = [phase === 'asks' && from !== undefined && to !== undefined, phase === 'asks']
  const last = points.at(-1)
  // A line that begins later than the minutes that count says nothing about them.
  const near = !late || (points[0]?.at ?? now) < endsAt(r) - 270
  const live = !ended && near && last
  const by = ended ? (to as number) - (from as number) : 0
  return {
    ...{ now, phase, ended, by, last: last?.at },
    usd: late ? (to ?? (live ? wouldEnd(points, endsAt(r), now) : undefined)) : last?.usd,
    ahead: live && from !== undefined && phase !== 'bet' ? aheadIn(r, from, points, now) : undefined,
    went: by > 0 ? 'up' : by < 0 ? 'down' : undefined,
    pays: ended && !is.went && !!(is.up || is.down) && now - endsAt(r) < PAYS,
    ...{ offline: false, stopped: undefined },
  }
}

/** One sentence: what the price has to do, how it stands, or how it ended. */
export function sentence(
  r: Round,
  s: Stands,
  is: RoundIs,
  far: (by: number, of: number) => string,
): { text: string; way?: Side | undefined } {
  const end = endsAt(r)
  const { ahead } = s
  if (s.ended) {
    const by = far(s.by, is.from ?? 0)
    if (!s.went) return { text: t`It ended where it began` }
    return { text: s.went === 'up' ? t`It went up by ${by}` : t`It went down by ${by}`, way: s.went }
  }
  if (s.offline) return { text: s.last ? t`No connection since ${secondAt(s.last)}` : t`You’re offline` }
  if (is.went === 'back' && s.phase === 'asks') return { text: t`Everybody got their money back` }
  if (s.stopped !== undefined && s.phase !== 'asks')
    return { text: s.stopped ? t`The price stopped at ${secondAt(s.stopped)}` : t`No price right now` }
  if (s.phase === 'bet')
    return {
      text:
        r.minutes >= 1_440
          ? t`Higher ${dayAt(end)} than ${dayAt(r.start)}?`
          : t`Higher at ${clockAt(end)} than at ${clockAt(r.start)}?`,
    }
  if (s.phase === 'made') return { text: t`The price to beat is being made` }
  if (s.phase === 'runs') {
    if (is.from === undefined) return { text: t`It’s on. Too early to call` }
    if (!ahead || ahead === 'close') return { text: t`Too close to call` }
    const by = far(ahead.by, is.from)
    return {
      text: ahead.side === 'up' ? t`Up is ahead by ${by}` : t`Down is ahead by ${by}`,
      way: ahead.side,
    }
  }
  if (!ahead) return { text: t`Time’s up. Stellar is deciding` }
  if (ahead === 'close' || ahead.by <= HARDLY * (is.from ?? 0))
    return { text: t`Time’s up, and it’s very close` }
  return { text: ahead.side === 'up' ? t`Time’s up. It looks like Up` : t`Time’s up. It looks like Down` }
}
