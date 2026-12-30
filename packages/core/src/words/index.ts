/**
 * What the wallet says. One place, so every surface uses the same words. Asked for each
 * time they're shown, so they're always in the language that's on.
 */

import { msg, plural } from '@lingui/core/runtime-macro'
import type { Stop } from '../bring/look.ts'
import type { Typed } from '../bring/words.ts'
import type { Want } from '../change/index.ts'
import { HELPER, OTHERS, type OtherId, OURS } from '../config/index.ts'
import { type Look, type Reason, type ReasonCode, TODAY } from '../flow/action.ts'
import type { PasskeyProblem } from '../keys/passkey.ts'
import { showUnits } from '../money.ts'
import { locale, ltr, say } from '../say.ts'
import type { SendProblem } from '../send/check.ts'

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

/** Why a new wallet needs its owner's own XLM. */
export const FREE = {
  get ever() {
    return say(msg`We’ve run out of free XLM.`)
  },
  get today() {
    return say(msg`Today’s free XLM is gone.`)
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
const halfway = () => say(msg`It stopped halfway`)
const allForToday = () => say(msg`That’s all for today`)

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
  if (detail === 'in-pool') return IN_POOL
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

/** Before they leave with their address: what's in the pool can't come along. */
export const IN_POOL = {
  get title() {
    return say(msg`Money is still in the pool`)
  },
  get text() {
    return say(msg`It can’t leave with your address. Pay back what you owe, and take the rest out first.`)
  },
}

/** Why an address they already have can't be done. Nothing on it was changed. */
export const STOP: Record<Stop, { title: string; text: string }> = {
  get safe() {
    return {
      title: say(msg`Already quantum-safe`),
      text: say(msg`Its passkey opens it now. The old key doesn’t.`),
    }
  },
  get off() {
    return {
      title: say(msg`This key is switched off`),
      text: say(msg`Another key controls it now. If you made it quantum-safe, open it with your passkey.`),
    }
  },
  get signers() {
    return {
      title: say(msg`Someone else signs for it too`),
      text: say(msg`Remove the other key in the wallet that added it, then come back.`),
    }
  },
  get limits() {
    return {
      title: say(msg`This key isn’t enough`),
      text: say(msg`It asks for more than one key before it changes. We can’t do that yet.`),
    }
  },
  get 'makes-a-coin'() {
    return {
      title: say(msg`This address makes its own coin`),
      text: say(msg`Switching its key off would stop the coin. Use an address that only holds money.`),
    }
  },
  get owes() {
    return {
      title: say(msg`Pay back your loan first`),
      text: say(msg`It owes money on Blend, and only its old key can pay that back.`),
    }
  },
}

/** What to say about recovery words or a key as they're typed. `button` is what's missing, in two or three words. */
export function typedProblem(t: Typed, shown = true): { button: string; text?: string } | undefined {
  switch (t.is) {
    case 'nothing':
      return { button: say(msg`Add your words`) }
    case 'more':
      // Twelve can be all of them, or half. Pressing the button says it's all of them.
      if (t.count === 12 && !t.unfinished) return undefined
      return { button: t.count ? say(msg`Add the rest`) : say(msg`Add the whole key`) }
    case 'wrong-word':
      // Typed as dots, so it isn't written out under them either.
      return {
        button: say(msg`Check word ${{ number: t.at }}`),
        text: shown
          ? say(msg`Word ${{ number: t.at }}, “${{ word: t.word }}”, isn’t a recovery word.`)
          : say(msg`Word ${{ number: t.at }} isn’t a recovery word.`),
      }
    case 'wrong-order': {
      const text = say(msg`These are real words, but not in a wallet’s order, or one is wrong.`)
      return {
        button: say(msg`Check the order`),
        text: shown ? text : `${text} ${say(msg`Press Show to check them.`)}`,
      }
    }
    case 'too-many':
      return {
        button: say(msg`Too many words`),
        text: say(msg`That’s ${{ count: t.count }} words. A wallet has 12 or 24.`),
      }
    case 'address':
      return {
        button: say(msg`Add your words`),
        text: say(msg`That’s its address. We need its words, or the secret key that starts with S.`),
      }
    case 'wrong-secret':
      return {
        button: say(msg`Check the key`),
        text: say(msg`That isn’t a whole secret key. It starts with S and has 56 letters and numbers.`),
      }
  }
}

/** Why it stopped halfway with an address they already had. */
/** `by`: the wallet that has its old key, when they never typed any words. */
export function stoppedBringing(why?: Reason, step?: string, by?: string): Stopped {
  const { code, detail } = why ?? {}
  const yours = by
    ? say(msg`Your money is safe, and ${{ name: by }} still opens it.`)
    : say(msg`Your money is safe. Your old words still work.`)
  if (detail === 'stopped') return { title: say(msg`You stopped it here`), text: yours, safe: yours }
  if (detail === 'disconnected')
    return {
      title: say(msg`${{ name: by ?? '' }} isn’t connected anymore`),
      text: say(msg`Your money is safe. Connect it again to carry on.`),
      connect: true,
    }
  if (detail === 'connected')
    return {
      title: say(msg`${{ name: by ?? '' }} is connected again`),
      text: say(msg`Carry on, and it asks you for the rest.`),
      safe: yours,
    }
  if (detail === 'come-back')
    return {
      title: halfway(),
      text: `${say(msg`Your address was used somewhere else meanwhile.`)} ${yours}`,
      safe: yours,
    }
  // Its old key is off, and what took over isn't what this device agreed to.
  if (detail === 'not-ours')
    return {
      title: say(msg`Don’t send money to this address`),
      text: say(
        msg`Its old key is off, but what took over isn’t what you agreed to. If your passkey opens it, move your money out.`,
      ),
      off: true,
    }
  if (detail === 'changed')
    return {
      title: say(msg`Something new on your address`),
      text: by
        ? say(msg`${{ name: by }} still opens it. Look again to see what’s new.`)
        : say(msg`Your old words still work. Type them again to see it.`),
      again: true,
    }
  if (code === 'too-little') {
    const more = /^\d+$/.test(detail ?? '') && ltr(`${showUnits(BigInt(detail as string), locale())} XLM`)
    return {
      title: more ? say(msg`Send it ${{ amount: more }} more`) : say(msg`Send it a little more XLM`),
      text: `${say(msg`Then carry on.`)} ${yours}`,
      short: true,
    }
  }
  if (detail === 'off') return { ...STOP.off, off: true }
  if (detail && detail in STOP) return { ...STOP[detail as Stop], again: true }
  if (code === 'limit' && detail === TODAY)
    return {
      title: allForToday(),
      text: step === 'locking' ? say(msg`Your money is safe.`) : yours,
      tomorrow: true,
    }
  if (detail === 'has-wallet')
    return {
      title: say(msg`That passkey is taken`),
      text: say(msg`It already looks after another address. Start again and make a new one.`),
      again: true,
    }
  // Once the last step may be out there, "your old words still work" could already be false.
  if (step === 'locking')
    return {
      title: say(msg`We’re not sure it finished`),
      text: say(msg`Your old key may be off already. Your money is safe either way.`),
    }
  // No reason at all means nothing went wrong: the page was closed, or the computer slept.
  const what = !why
    ? say(msg`It closed before it finished.`)
    : code === 'limit'
      ? say(msg`Too many tries in a short time.`)
      : say(msg`No answer in time.`)
  return { title: halfway(), text: `${what} ${yours}`, safe: yours }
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

/** A payment through a one-time address takes two blocks more. */
export const twoSteps = () => say(msg`Takes about 15 seconds. You can close this.`)

/** On the button while something is missing, and under the field when something is wrong. */
export function sendProblem(
  p: SendProblem,
  coin: string,
  borrows: bigint = HELPER.coin,
  link?: boolean,
): { button: string; field?: 'to' | 'amount' | 'memo'; text?: string } {
  const another = () => say(msg`Use another address`)
  const notEnough = () => say(msg`Not enough ${{ coin }}`)
  switch (p) {
    case 'no-address':
      return { button: say(msg`Add an address`) }
    case 'bad-address':
      return {
        button: say(msg`Check the address`),
        field: 'to',
        text: say(msg`That isn’t a Stellar address. Check for a missing or wrong letter.`),
      }
    case 'own-address':
      return { button: another(), field: 'to', text: say(msg`That’s this wallet’s own address.`) }
    case 'no-amount':
      return { button: say(msg`Enter an amount`) }
    case 'bad-amount':
      return {
        button: say(msg`Enter an amount`),
        field: 'amount',
        text: say(msg`Use numbers, with up to 7 places after the point.`),
      }
    case 'too-much':
      return { button: notEnough(), field: 'amount', text: say(msg`You don’t have that much ${{ coin }}.`) }
    case 'on-its-way':
      return {
        button: notEnough(),
        field: 'amount',
        text: say(msg`Some is already on its way. Use Max.`),
      }
    case 'opens-with-more':
      return {
        button: say(msg`Send at least 1 XLM`),
        field: 'amount',
        text: say(msg`This address is new. Opening it takes at least 1 XLM.`),
      }
    case 'must-open-first':
      return {
        button: say(msg`Send XLM first`),
        field: 'to',
        text: say(msg`This address is new. Send it 1 XLM first, then it can add ${{ coin }}.`),
      }
    case 'needs-memo':
      return {
        button: say(msg`Add the memo`),
        field: 'memo',
        text: say(
          msg`Copy it from the exchange’s deposit page. Without it, they can’t tell the money is yours.`,
        ),
      }
    case 'bad-memo':
      return {
        button: say(msg`Check the memo`),
        field: 'memo',
        text: say(msg`That’s too long. A memo has 28 letters at most.`),
      }
    case 'two-memos':
      return {
        button: say(msg`Remove the memo`),
        field: 'memo',
        text: say(msg`This address already has the number inside. It doesn’t need a memo.`),
      }
    case 'not-open':
      return {
        button: another(),
        field: 'to',
        text: say(msg`Nobody has opened this address. Check it’s right.`),
      }
    case 'no-memo-there':
      return {
        button: say(msg`Send without the memo`),
        field: 'memo',
        text: say(msg`A memo can’t go to this address.`),
      }
    case 'needs-xlm': {
      const amount = ltr(`${showUnits(borrows, locale())} XLM`)
      return {
        // Sending less leaves some over. With another coin there's nothing to lower, so they need to get some.
        button: coin === 'XLM' ? notEnough() : say(msg`Add XLM`),
        field: 'amount',
        text: `${link ? say(msg`A link needs ${{ amount }} to spare.`) : say(msg`Exchanges need ${{ amount }} to spare.`)} ${coin === 'XLM' ? say(msg`Use Max.`) : say(msg`It all comes back.`)}`,
      }
    }
    case 'no-contract':
      return {
        button: say(msg`Check the address`),
        field: 'to',
        text: say(msg`Nothing is there. Money sent to it would be lost.`),
      }
    case 'would-be-stuck':
      return {
        button: another(),
        field: 'to',
        text: say(msg`Money sent there could never come back out.`),
      }
    case 'only-sends':
      return {
        button: another(),
        field: 'to',
        text: say(msg`This exchange only pays out from here. Use its deposit address.`),
      }
    case 'retired':
      return {
        button: another(),
        field: 'to',
        text: say(msg`No longer used. Money sent here may be lost.`),
      }
    case 'fraud':
      return {
        button: another(),
        field: 'to',
        text: say(msg`People have reported this address for fraud.`),
      }
    case 'ask-memo':
      return {
        button: say(msg`Did they give you a memo?`),
        field: 'memo',
        text: say(msg`If they did, your money needs it to find you.`),
      }
    case 'cannot-receive':
      return {
        button: say(msg`They can’t receive ${{ coin }}`),
        field: 'to',
        text: say(msg`They haven’t added ${{ coin }} yet. Send XLM, or ask them to add it.`),
      }
  }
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
