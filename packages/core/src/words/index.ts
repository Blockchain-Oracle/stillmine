/**
 * What the wallet says. One place, so every surface uses the same words. Asked for each
 * time they're shown, so they're always in the language that's on.
 */

import { msg, plural } from '@lingui/core/runtime-macro'
import type { Want } from '../change/index.ts'
import { OTHERS, type OtherId, OURS } from '../config/index.ts'
import { type Look, type Reason, type ReasonCode, TODAY } from '../flow/action.ts'
import type { PasskeyProblem } from '../keys/passkey.ts'
import { showUnits } from '../money.ts'
import { locale, ltr, say } from '../say.ts'

/** Beside "Why", after something didn't go through. */
export const WHY: Record<ReasonCode, string> = {
  get 'too-little'() {
    return say(msg`Not enough left`)
  },
  get 'opens-with-more'() {
    return say(msg`New addresses need 1 XLM`)
  },
  get 'not-accepted'() {
    return say(msg`They can’t receive this coin`)
  },
  get blocked() {
    return say(msg`This coin’s issuer blocked it`)
  },
  get 'each-holder'() {
    return say(msg`This coin can’t go with a memo`)
  },
  get 'too-old'() {
    return say(msg`It waited too long`)
  },
  get 'not-allowed'() {
    return say(msg`This wallet can’t do that`)
  },
  get 'key-removed'() {
    return say(msg`This device was removed`)
  },
  get renew() {
    return say(msg`Protection needs renewing`)
  },
  get 'price-moved'() {
    return say(msg`The price moved`)
  },
  get 'no-route'() {
    return say(msg`Nobody trades these two right now`)
  },
  get 'pool-closed'() {
    return say(msg`The pool is paused right now`)
  },
  get 'pool-full'() {
    return say(msg`Too much of it is lent out right now`)
  },
  get 'too-soon'() {
    return say(msg`It gives nothing back for half an hour after money went in`)
  },
  get 'too-much'() {
    return say(msg`What you put down doesn’t cover it`)
  },
  get 'no-price'() {
    return say(msg`The pool has no price it can trust`)
  },
  get 'being-sold'() {
    return say(msg`What you put down is being sold`)
  },
  get 'one-first'() {
    return say(msg`Your last one is still on its way`)
  },
  get 'way-closed'() {
    return say(msg`Nothing goes to that network right now`)
  },
  get 'market-paused'() {
    return say(msg`Its market is paused right now`)
  },
  get 'market-fast'() {
    return say(msg`The price is moving fast. New trades open again in a few minutes`)
  },
  get 'market-full'() {
    return say(msg`So much is open there that it takes no more`)
  },
  get 'price-old'() {
    return say(msg`It took longer than a minute, and the price was too old`)
  },
  get 'trade-open'() {
    return say(msg`Close your other one first`)
  },
  get 'trade-gone'() {
    return say(msg`It changed or closed in the meantime`)
  },
  get 'trade-small'() {
    return say(msg`At least $10 has to stay in`)
  },
  get 'stop-wrong'() {
    return say(msg`The price has already passed it`)
  },
  get 'trade-locked'() {
    return say(msg`Zenex closes nothing in the first half minute`)
  },
  get 'bring-money'() {
    return say(msg`It can’t pay its loan back without a few more dollars`)
  },
  get 'round-closed'() {
    return say(msg`That round has closed`)
  },
  get 'round-waits'() {
    return say(msg`Betting waits until the price is steady`)
  },
  get 'round-most'() {
    return say(msg`That’s more than one round takes`)
  },
  get busy() {
    return say(msg`Stellar was too busy`)
  },
  get limit() {
    return say(msg`Too many tries in a short time`)
  },
  get unexpected() {
    return say(msg`It would do more than you asked`)
  },
  get other() {
    return say(msg`Stellar refused it`)
  },
}

/** What to do about it, when there's something the person can do. */
export const FIX: Partial<Record<ReasonCode, string>> = {
  get 'too-little'() {
    return say(msg`Send less, or receive some first.`)
  },
  get 'opens-with-more'() {
    return say(msg`Send at least 1 XLM to open it.`)
  },
  get 'not-accepted'() {
    return say(msg`Send XLM, or ask them to add this coin.`)
  },
  get blocked() {
    return say(msg`Send another coin, or ask its issuer.`)
  },
  get 'each-holder'() {
    return say(msg`Send another coin.`)
  },
  get 'key-removed'() {
    return say(msg`Use another device, or your backup words.`)
  },
  get 'price-moved'() {
    return say(msg`Look at the new price.`)
  },
  get 'no-route'() {
    return say(msg`Try less, or another coin.`)
  },
  get 'pool-closed'() {
    return say(msg`Try again later.`)
  },
  get 'pool-full'() {
    return say(msg`Try less, or try again later.`)
  },
  get 'too-soon'() {
    return say(msg`Try again later.`)
  },
  get 'too-much'() {
    return say(msg`Borrow less, or put down more.`)
  },
  get 'no-price'() {
    return say(msg`Try again in a few minutes.`)
  },
  get 'one-first'() {
    return say(msg`Wait until it’s done.`)
  },
  get 'way-closed'() {
    return say(msg`Try again later.`)
  },
  get busy() {
    return say(msg`Try again in a minute.`)
  },
  get limit() {
    return say(msg`Try again in a minute.`)
  },
}

/** The same two, for a reason that says more than its kind. */
export const whyOf = ({ code, detail }: Reason) =>
  code === 'limit' && detail === TODAY ? say(msg`We’ve sent all we can today`) : WHY[code]
export const fixOf = ({ code, detail }: Reason) =>
  code === 'limit' && detail === TODAY ? say(msg`Try again tomorrow.`) : FIX[code]

/** Shown until the other window is done. Then this one carries on by itself. */
export const ELSEWHERE = {
  get title() {
    return say(msg`Already open in another window`)
  },
  get text() {
    return say(msg`It’s being done there. You can close this one, or wait here.`)
  },
}

/** A page that says why something stopped, and what its button may do. */
export interface Stopped {
  title: string
  text: string
  /** They have to look at their address first. */
  again?: boolean
  /** It needs XLM, so the address has to be there to copy. */
  short?: boolean
  /** Another key controls the address now. */
  off?: boolean
  /** The wallet on their phone has to be connected again. */
  connect?: boolean
  /** Nothing helps before a new day. */
  tomorrow?: boolean
  /** Only what's sure, for when the page has something newer to say. */
  safe?: string
}
export const halfway = () => say(msg`It stopped halfway`)
export const allForToday = () => say(msg`That’s all for today`)

/** Why making a wallet stopped. Whatever it was, nothing is lost. */
export function stopped({ code, detail }: Partial<Reason> = {}): Stopped {
  if (code === 'limit' && detail === TODAY)
    return {
      title: allForToday(),
      text: say(msg`We can only make so many a day. Nothing is lost.`),
      tomorrow: true,
    }
  return {
    title: halfway(),
    text:
      code === 'limit'
        ? say(msg`Too many tries in a short time. Nothing is lost.`)
        : code === 'busy'
          ? say(msg`We didn’t get an answer in time. Nothing is lost.`)
          : code === 'not-allowed'
            ? say(msg`This passkey already has a wallet. Start again, then open it.`)
            : say(msg`Nothing is lost. Carry on from here.`),
  }
}

const nameOf = (coin: string) => (coin === 'native' ? 'XLM' : (coin.split(':')[0] ?? coin))

/** A change to the wallet itself, while it runs and once it's done. */
export const CHANGING: Record<Want['kind'], (w: Want) => { doing: string; done: string; note: string }> = {
  renew: (w) => {
    const heals = 'heals' in w ? w.heals : undefined
    if (heals === 'loose')
      return {
        doing: say(msg`Shutting them out`),
        done: say(msg`They’re out`),
        note: say(msg`Only your keys open this wallet.`),
      }
    if (heals === 'leaving')
      return {
        doing: say(msg`Calling it off`),
        done: say(msg`You’re staying`),
        note: say(msg`Those new words open nothing.`),
      }
    if (heals === 'open')
      return {
        doing: say(msg`Locking it`),
        done: say(msg`It’s locked`),
        note: say(msg`Nothing else changed.`),
      }
    if (heals === 'coins')
      return {
        doing: say(msg`Getting your coins ready`),
        done: say(msg`Your coins are ready`),
        note: say(msg`You can send all of them now.`),
      }
    return {
      doing: say(msg`Renewing`),
      done: say(msg`Renewed`),
      note: say(msg`It renews by itself from here.`),
    }
  },
  coin: (w) => {
    const code = nameOf('coin' in w ? w.coin : '')
    return {
      doing: say(msg`Adding ${{ code }}`),
      done: say(msg`${{ code }} added`),
      note: say(msg`This address can hold ${{ code }} now.`),
    }
  },
  drop: (w) => {
    const code = nameOf('coin' in w ? w.coin : '')
    return {
      doing: say(msg`Removing ${{ code }}`),
      done: say(msg`${{ code }} removed`),
      note: say(msg`You can add it again any time.`),
    }
  },
  collection: () => ({
    doing: say(msg`Allowing this collection`),
    done: say(msg`You can send these now`),
    note: say(msg`Any of this collection, for half a year.`),
  }),
  remove: (w) => {
    const { was, keys } = { was: undefined, keys: [], ...w }
    if (was === 'words')
      return {
        doing: say(msg`Switching off the old words`),
        done: say(msg`Old words are off`),
        note: say(msg`They don’t open this wallet anymore.`),
      }
    const many = keys.length > 1
    return {
      doing: many ? say(msg`Cutting them off`) : say(msg`Cutting it off`),
      done: many ? say(msg`They’re cut off`) : say(msg`It’s cut off`),
      note:
        was === 'passkey'
          ? say(msg`The old passkey can’t open this wallet anymore.`)
          : many
            ? say(msg`They can’t open this wallet anymore.`)
            : say(msg`It can’t open this wallet anymore.`),
    }
  },
  leave: () => ({
    doing: say(msg`Handing it over`),
    done: say(msg`Your address has left`),
    note: say(msg`Your new words open it now, in a wallet that takes extra signers. This device forgets it.`),
  }),
}

/** What's wrong with a wallet, and what the one button for it says. */
export const STANDS: Record<'open' | 'loose' | 'renews' | 'left', { title: string; fix: string }> = {
  get open() {
    return { title: say(msg`A change isn’t finished`), fix: say(msg`Finish it`) }
  },
  get loose() {
    return { title: say(msg`Someone may still have a way in`), fix: say(msg`Shut them out`) }
  },
  /** Said with the day, where there is one. */
  get renews() {
    return { title: say(msg`Sending stops soon`), fix: say(msg`Renew now`) }
  },
  get left() {
    return {
      title: say(msg`This address has left`),
      fix: say(msg`A normal key opens it now, not Stillmine`),
    }
  },
}

/** A goodbye was signed and not finished, or calling it off didn't work yet. Which of the two it is. */
export const mayLeave = ({ want, id }: { want: Want; id?: string }): 'leaving' | 'staying' | undefined =>
  want.kind === 'leave'
    ? id
      ? 'leaving'
      : undefined
    : want.kind === 'renew' && want.heals === 'leaving'
      ? 'staying'
      : undefined

/**
 * Why a change to the wallet stopped. `open`: Stellar shows it halfway, and it has to be finished. `leaving`: papers that
 * hand the address over are signed, and work until the account changes.
 */
export function changeStopped(
  { code, detail, open }: Reason & { open?: boolean },
  leaving?: 'leaving' | 'staying',
): {
  title: string
  text: string
  /** Trying again can't help. */
  over?: boolean
} {
  if (open)
    return {
      title: say(msg`Finish this now`),
      text: say(msg`The last change stopped halfway. Finish it, so nobody else can get in.`),
    }
  if (code === 'busy' && detail === 'other-window') return { title: ELSEWHERE.title, text: ELSEWHERE.text }
  if (code === 'key-removed')
    return { title: say(msg`This device was removed`), text: `${FIX[code]}`, over: true }
  if (leaving && code !== 'too-little')
    return {
      title: leaving === 'leaving' ? say(msg`Leaving isn’t finished`) : say(msg`Staying isn’t finished`),
      text: say(msg`Keep your new words. Your address could still go over to them.`),
    }
  if (code === 'too-little') {
    const more = detail && /^[0-9]+$/.test(detail) && ltr(`${showUnits(BigInt(detail), locale())} XLM`)
    const stays = say(msg`Stellar sets it aside. It stays yours.`)
    return {
      title: more ? say(msg`It needs ${{ amount: more }} more`) : say(msg`It needs a little more XLM`),
      text: leaving ? `${stays} ${say(msg`Keep your new words until this is done.`)}` : stays,
    }
  }
  if (code === 'busy')
    return {
      title: say(msg`It didn’t finish`),
      text: say(msg`Stellar didn’t answer in time. Nothing is lost.`),
    }
  if (detail === 'still-open') return STILL_OPEN
  if (detail === 'asleep')
    return {
      title: say(msg`Nothing changed`),
      text: say(
        msg`Stillmine’s contract is asleep on Stellar, and somebody has to wake it first. You can still leave.`,
      ),
    }
  if (detail === 'coin-left')
    return {
      title: say(msg`There’s still some left`),
      text: say(msg`Sell it or send it first. Then it can be removed.`),
    }
  if (detail === 'coin-lent')
    return {
      title: say(msg`It’s still in Earn`),
      text: say(msg`Take it out, or pay it back, first. Then it can be removed.`),
    }
  if (detail === 'coin-stays')
    return {
      title: say(msg`It couldn’t be removed`),
      text: say(msg`Something else on Stellar still uses it, like an offer on an exchange. End that first.`),
    }
  const fix = fixOf({ code, detail })
  return { title: say(msg`Nothing changed`), text: `${whyOf({ code, detail })}.${fix ? ` ${fix}` : ''}` }
}

/** Before they leave with their address: a trade, a loan or money that's lent out can't come along. */
export const STILL_OPEN = {
  get title() {
    return say(msg`Close what’s open first`)
  },
  get text() {
    return say(msg`Only this wallet can end it, and it stops when you leave.`)
  },
}

/** The heading while something is on its way, and the quiet line under its steps. */
const sending = (note?: string) => ({ title: say(msg`Sending`), ...(note && { note }) })
export const ON_ITS_WAY: Record<Look, { title: string; note?: string }> = {
  get handing() {
    return sending()
  },
  get offline() {
    return {
      title: say(msg`Waiting for internet`),
      note: say(msg`Keep Stillmine open. Back online within 2 minutes, it goes. After that, it won’t.`),
    }
  },
  get unsent() {
    return {
      title: say(msg`Not sent yet`),
      note: say(msg`Our server isn’t answering. Keep Stillmine open while we try again.`),
    }
  },
  get away() {
    return sending(say(msg`You’re offline. It carries on without you. You can close this.`))
  },
  get waiting() {
    return sending(say(msg`Takes under 10 seconds. You can close this.`))
  },
  get confirming() {
    return sending(say(msg`Takes under 10 seconds. You can close this.`))
  },
  get slow() {
    return sending(say(msg`Taking longer than usual. You can close this.`))
  },
  get still() {
    return {
      title: say(msg`Still checking`),
      note: say(msg`Stellar hasn’t answered yet. Don’t send it again until we know. You can close this.`),
    }
  },
  get passing() {
    return sending(say(msg`One more step, about 5 seconds. You can close this.`))
  },
  get stuck() {
    return {
      title: say(msg`They didn’t take it`),
      note: say(msg`It’s still yours, and comes back within the hour.`),
    }
  },
  get done() {
    return { title: say(msg`Sent`) }
  },
  get failed() {
    return { title: say(msg`Didn’t go through`) }
  },
}

export const PASSKEY: Record<PasskeyProblem, string> = {
  get unsupported() {
    return say(msg`This browser can’t make a passkey. Use Chrome or Safari.`)
  },
  get 'no-keeper'() {
    return say(msg`This phone has nowhere to keep a passkey. Turn on a password manager in its settings.`)
  },
  get 'no-secret'() {
    return say(msg`That passkey won’t work. Save it on your phone instead.`)
  },
  get cancelled() {
    return say(msg`Cancelled. Nothing was sent.`)
  },
  get 'no-answer'() {
    return say(msg`The prompt never came back. Open this in a full tab.`)
  },
  get 'not-linked'() {
    return say(msg`Your phone is still checking that this app is ours. Try again in a minute.`)
  },
  get 'wrong-passkey'() {
    return say(msg`This isn’t the passkey for this wallet. Pick the one you made for it.`)
  },
  get failed() {
    return say(msg`That didn’t work. Try again.`)
  },
}

export type Asked =
  | 'make'
  | 'protect'
  | 'open'
  | 'unlock'
  | 'pay'
  | 'carry-on'
  | 'undo'
  | 'change'
  | 'save-words'
  | 'show-words'
  | 'new-key'

/** What closing the passkey prompt meant depends on what was being asked. */
export const passkeyProblem = (p: PasskeyProblem, asked: Asked): string => {
  if (p !== 'cancelled') return PASSKEY[p]
  switch (asked) {
    case 'make':
      return say(msg`Cancelled. No wallet was made.`)
    case 'protect':
      return say(msg`Cancelled. Nothing changed on your address.`)
    case 'open':
    case 'show-words':
      return say(msg`Cancelled.`)
    case 'unlock':
      return say(msg`Cancelled. Still locked.`)
    case 'pay':
      return PASSKEY.cancelled
    case 'save-words':
      return say(msg`Cancelled. The words don’t work yet.`)
    case 'new-key':
      return say(msg`Cancelled. No passkey was made.`)
    default:
      return say(msg`Cancelled. Nothing changed.`)
  }
}

/** "1 minute ago". Only for the last little while. */
export function ago(at: number, now: number): string {
  const minutes = Math.floor((now - at) / 60_000)
  return minutes < 1
    ? say(msg`a moment ago`)
    : say(plural({ minutes }, { one: '# minute ago', other: '# minutes ago' }))
}

/** The first two of another network's address are the same for everyone. */
export const short = (address: string) =>
  `${address.slice(0, address.startsWith('0x') ? 6 : 4)}…${address.slice(-4)}`

/** A network that isn't Stellar, in the middle of a sentence. Without a name it's one we don't know. */
export const placeName = (id?: OtherId) => (id ? OTHERS[id].name : say(msg`another network`))

/** Who it is, when we know for certain. Only ever by the whole address. */
export const called = (address: string) => (OURS.includes(address) ? 'Stillmine' : short(address))
