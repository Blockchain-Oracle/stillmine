/** After the slide: on its way, done and what came of it, or not done and why. In the place the tray was in. */
import { t } from '@lingui/core/macro'
import { TRADE } from '@stillmine/core/config'
import { type Action, look, needsLastLook, type Trade, whyFailed } from '@stillmine/core/flow'
import { ltr, percent } from '@stillmine/core/say'
import { type Open, thingIdOf } from '@stillmine/core/trade/check'
import { ON_ITS_WAY, WHY } from '@stillmine/core/words'
import { useEffect, useRef } from 'react'
import { useOnline } from '../../data.tsx'
import { Button } from '../../parts.tsx'
import { useWhole } from '../amount/rows.tsx'
import { useMoney, useNow } from '../bindings.tsx'
import { useShows } from '../frame.tsx'
import { End, useTook } from '../market/after.tsx'
import type { Theirs } from '../market/theirs.tsx'
import { usdOf } from '../rounds/slips.ts'
import { useTap } from '../swap/going.tsx'
import { fixSwap, whySwap } from '../swap/says.ts'
import { ThingLogo } from '../thing.tsx'
import type { Said } from './add.tsx'
import { useFills, waitsFor } from './fills.ts'
import type { Live } from './live.ts'
import { farOf, NAME, nameOf, signed, timesOf } from './words.ts'

/** How far the ring is after each step. */
const [CHECKS, SENDS, FILLS] = [0.45, 0.85, 0.94]
/** What came of it is looked at for this long before the trade itself stands there, in milliseconds. */
const LOOKS = 2_100

interface AfterOf {
  a: Action
  what: Trade
  /** What was slid for. Missing after the page was opened again. */
  said: Said
  /** The trade as it stands now, once Stellar has said so. */
  open: Open | undefined
  now: Live | undefined
  onAgain: () => void
  onDone: () => void
  onClose: (() => void) | undefined
  /** Whose trade it was first. Theirs is on the page, so this stays until it's closed. */
  theirs?: Theirs | undefined
  onSee?: (() => void) | undefined
}

export function After({
  a,
  what: w,
  said,
  open,
  now: price,
  onAgain,
  onDone,
  onClose,
  onSee,
  theirs,
}: AfterOf) {
  const online = useOnline()
  const { price: written } = useMoney()
  const now = useNow(500)
  useShows(a.id)
  const fills = useFills(a, now)
  const over = a.state === 'done' && !fills
  useTap(over)
  const took = useTook(a, over)
  // Zenex pays a moment after it has the order, so what came with the order itself isn't the money.
  const says = useWords(w, said, open, over && w.by !== 'zenex' ? a.end?.got : undefined)
  const after = theirs ? t`Copied from ${theirs.name}` : says.after
  const logo = <ThingLogo of={{ id: thingIdOf(w.on), code: w.on }} plain />
  const ends = useRef(onDone)
  ends.current = onDone
  const stays = !!theirs
  useEffect(() => {
    if (!over || stays) return
    const id = setTimeout(() => ends.current(), LOOKS)
    return () => clearTimeout(id)
  }, [over, stays])

  if (a.state === 'failed') {
    const why = whyFailed(a)
    const moved = why === 'price-moved'
    const at = price && written(price.usd)
    const name = nameOf(w.on)
    const safe = needsLastLook(a) ? t`Your money hasn’t moved.` : t`Your money didn’t move.`
    return (
      <End
        logo={logo}
        title={
          moved
            ? t`It moved more than ${ltr(percent((said.moves ?? TRADE.moves) / 10_000))}`
            : needsLastLook(a)
              ? ON_ITS_WAY.unsent.title
              : t`Didn’t go through`
        }
        says={(moved
          ? [at ? t`${name} is at ${at} now, so nothing happened.` : `${WHY[why]}.`, safe]
          : [`${whySwap(a.no ?? { code: why })}.`, safe, a.no && fixSwap(a.no)]
        )
          .filter(Boolean)
          .join(' ')}
      >
        <div className="or-two">
          <Button quiet onClick={onDone}>{t`Not now`}</Button>
          <Button onClick={onAgain}>{t`Try again`}</Button>
        </div>
      </End>
    )
  }
  if (fills === 'never')
    return (
      <End
        logo={logo}
        title={t`${NAME[w.by]} didn’t take it`}
        says={
          w.does === 'close'
            ? t`Your trade is still open. Close it again.`
            : t`Nothing was opened, and your money can come back.`
        }
      >
        <Button onClick={onDone}>{t`OK`}</Button>
      </End>
    )
  if (fills)
    return (
      <End {...{ logo, onClose }} done={FILLS} title={says.goes} says={waitsFor(w.does, fills === 'late')} />
    )
  if (over)
    return (
      <End
        logo={logo}
        good
        title={says.done}
        says={after ? (took ? t`${after}, in ${took} seconds` : after) : (says.alone ?? '')}
      >
        {stays && (
          <div className="or-two">
            {onSee && <Button quiet onClick={onSee}>{t`See yours`}</Button>}
            <Button onClick={onDone}>{t`Done`}</Button>
          </div>
        )}
      </End>
    )
  const seen = look(a, now, online)
  const waits = seen !== 'slow' && ['offline', 'unsent', 'still'].includes(seen)
  return (
    <End
      logo={logo}
      done={a.sent ? SENDS : CHECKS}
      title={waits ? ON_ITS_WAY[seen].title : says.goes}
      says={waits ? (ON_ITS_WAY[seen].note ?? '') : says.about}
      onClose={onClose}
    >
      {seen === 'slow' && <p className="or-step">{t`Taking longer than usual`}</p>}
    </End>
  )
}

interface Words {
  goes: string
  about: string
  done: string
  /** Said with the seconds it took. */
  after?: string | undefined
  /** Said alone: it's about what happens from now on. */
  alone?: string
}

function useWords(w: Trade, said: Said, open: Open | undefined, got: string | undefined): Words {
  const { price, money } = useMoney()
  const whole = useWhole()
  const { long } = w
  const name = nameOf(w.on)
  const put = said.put ?? usdOf(BigInt(w.puts ?? 0))
  const cents = (n: number) => whole(Math.round(n * 100) / 100)
  const size = t`${cents(said.size ?? put * w.times)} of ${name}`
  if (w.does === 'open')
    return {
      goes: long ? t`Opening your long` : t`Opening your short`,
      about: w.times > 1 ? `${size}, ${timesOf(w.times)}` : size,
      done: long ? t`You’re long ${size}` : t`You’re short ${size}`,
      after: open ? t`At ${price(usdOf(open.from))}` : undefined,
      alone: t`It’s open now`,
    }
  if (w.does === 'add') {
    // What's open is read again a moment later, so until then it's what the tray said.
    const ends = said.at
      ? price(said.at)
      : open?.ends && said.put === undefined
        ? price(usdOf(open.ends))
        : ''
    return {
      goes: t`Adding ${cents(put)}`,
      about: long ? t`to your long` : t`to your short`,
      done: t`${cents(put)} added`,
      alone: ends
        ? long
          ? t`Your long ends at ${ends} now`
          : t`Your short ends at ${ends} now`
        : long
          ? t`No price ends your long now`
          : t`No price ends your short now`,
    }
  }
  if (w.does === 'undo') {
    const back = money(usdOf(BigInt(w.amount)))
    return {
      goes: t`Taking ${back} back`,
      about: t`from ${NAME[w.by]}`,
      done: t`${back} is back in your wallet`,
      alone: t`Nothing is open`,
    }
  }
  if (w.does === 'close') {
    const back = usdOf(BigInt(got ?? w.amount))
    // Zenex says what it gave a moment after this. Until its slip is there, this is only what we expect.
    const soon = w.by === 'zenex'
    const won = soon || said.put === undefined ? undefined : signed(back - said.put, money)
    return {
      goes: long ? t`Closing your long` : t`Closing your short`,
      about: said.size === undefined ? name : size,
      done: soon ? t`About ${money(back)} is on its way home` : t`${money(back)} is back in your wallet`,
      after: won && t`${won} on ${cents(said.put ?? 0)}`,
      alone: soon ? t`In your wallet in a few seconds` : t`It’s in your wallet`,
    }
  }
  const profit = said.goal ? said.goal === 'profit' : w.stop === undefined && w.follow === undefined
  const at = said.at ? price(said.at) : ''
  const title = long ? t`${name} long` : t`${name} short`
  if (said.off)
    return {
      goes: profit ? t`Taking take profit off` : t`Taking stop loss off`,
      about: title,
      done: profit ? t`Take profit is off` : t`Stop loss is off`,
      alone: long ? t`Your long stays open until you close it` : t`Your short stays open until you close it`,
    }
  const much = said.money === undefined ? '' : signed(said.money, cents)
  const far = said.follows && farOf(said.follows)
  return {
    goes: profit ? t`Setting take profit` : t`Setting stop loss`,
    about: far || !much ? title : t`${much}, when ${name} is at ${at}`,
    done: profit ? t`Take profit is set` : t`Stop loss is set`,
    alone: far
      ? long
        ? t`It closes ${far} under the highest ${name} gets`
        : t`It closes ${far} over the lowest ${name} gets`
      : long
        ? t`Your long closes by itself at ${at}`
        : t`Your short closes by itself at ${at}`,
  }
}
