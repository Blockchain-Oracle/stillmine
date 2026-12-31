/** What's said on the pages behind Home: making a wallet, bringing one, paying. Kept apart so that Home opens faster. */
import { msg } from '@lingui/core/runtime-macro'
import type { Stop } from '../bring/look.ts'
import type { Typed } from '../bring/words.ts'
import { HELPER } from '../config/index.ts'
import { type Reason, TODAY } from '../flow/action.ts'
import { showUnits } from '../money.ts'
import { locale, ltr, say } from '../say.ts'
import type { SendProblem } from '../send/check.ts'
import { allForToday, halfway, type Stopped } from './index.ts'

/** Why a new wallet needs its owner's own XLM. */
export const FREE = {
  get ever() {
    return say(msg`We’ve run out of free XLM.`)
  },
  get today() {
    return say(msg`Today’s free XLM is gone.`)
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
