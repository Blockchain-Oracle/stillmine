/** What the wallet says. One place, so every surface uses the same words. */

import type { Stop } from '../bring/look.ts'
import type { Typed } from '../bring/words.ts'
import type { Want } from '../change/index.ts'
import { HELPER, OURS } from '../config/index.ts'
import { type Look, type Reason, type ReasonCode, TODAY } from '../flow/action.ts'
import type { PasskeyProblem } from '../keys/passkey.ts'
import { fromUnits, showUnits } from '../money.ts'
import type { SendProblem } from '../send/check.ts'

/** Beside "Why", after something didn't go through. */
export const WHY: Record<ReasonCode, string> = {
  'too-little': 'Not enough left',
  'opens-with-more': 'New addresses need 1 XLM',
  'not-accepted': 'They can’t receive this coin',
  blocked: 'This coin’s issuer blocked it',
  'each-holder': 'This coin can’t go with a memo',
  'too-old': 'It waited too long',
  'not-allowed': 'This wallet can’t do that',
  'key-removed': 'This device was removed',
  renew: 'Protection needs renewing',
  busy: 'Stellar was too busy',
  limit: 'Too many in a short time',
  unexpected: 'It would do more than you asked',
  other: 'Stellar refused it',
}

/** What to do about it, when there's something the person can do. */
export const FIX: Partial<Record<ReasonCode, string>> = {
  'too-little': 'Send less, or receive some first.',
  'opens-with-more': 'Send at least 1 XLM to open it.',
  'not-accepted': 'Send XLM, or ask them to add this coin.',
  blocked: 'Send another coin, or ask its issuer.',
  'each-holder': 'Send another coin.',
  'key-removed': 'Use another device, or your backup words.',
  busy: 'Try again in a minute.',
  limit: 'Try again in a minute.',
}

/** The same two, for a reason that says more than its kind. */
export const whyOf = ({ code, detail }: Reason) =>
  code === 'limit' && detail === TODAY ? 'Today’s limit is reached' : WHY[code]
export const fixOf = ({ code, detail }: Reason) =>
  code === 'limit' && detail === TODAY ? 'Try again tomorrow.' : FIX[code]

/** Shown until the other window is done. Then this one carries on by itself. */
export const ELSEWHERE = {
  title: 'Open in another window',
  text: 'It’s being done there. You can close this one, or wait here.',
}

/** Why a new wallet needs its owner's own XLM. */
export const FREE = {
  ever: 'We’ve run out of free XLM.',
  today: 'Today’s free XLM is gone.',
}

/** Why making a wallet stopped. Whatever it was, nothing is lost. */
export const stopped = ({ code }: Partial<Reason> = {}) =>
  code === 'limit'
    ? 'That’s all we can do for today. Nothing is lost. Carry on tomorrow.'
    : code === 'busy'
      ? 'We didn’t get an answer in time. Nothing is lost.'
      : code === 'not-allowed'
        ? 'This passkey already has a wallet. Start again, then open it.'
        : 'Nothing is lost. Carry on from here.'

const nameOf = (coin: string) => (coin === 'native' ? 'XLM' : (coin.split(':')[0] ?? coin))

/** A change to the wallet itself, while it runs and once it's done. */
export const CHANGING: Record<Want['kind'], (w: Want) => { doing: string; done: string; note: string }> = {
  renew: (w) => {
    const heals = 'heals' in w ? w.heals : undefined
    if (heals === 'loose')
      return { doing: 'Shutting them out', done: 'They’re out', note: 'Only your keys open this wallet.' }
    if (heals === 'leaving')
      return { doing: 'Calling it off', done: 'You’re staying', note: 'Those new words open nothing.' }
    if (heals === 'open') return { doing: 'Closing it', done: 'It’s closed', note: 'Nothing else changed.' }
    return { doing: 'Renewing', done: 'Renewed', note: 'It renews by itself from here.' }
  },
  coin: (w) => {
    const code = nameOf('coin' in w ? w.coin : '')
    return { doing: `Adding ${code}`, done: `${code} added`, note: `This address can hold ${code} now.` }
  },
  collection: () => ({
    doing: 'Allowing this collection',
    done: 'You can send these now',
    note: 'Any of this collection, for half a year.',
  }),
  remove: (w) => {
    const { was, keys } = { was: undefined, keys: [], ...w }
    if (was === 'words')
      return {
        doing: 'Switching off the old words',
        done: 'Old words are off',
        note: 'They don’t open this wallet anymore.',
      }
    const many = keys.length > 1
    return {
      doing: `Cutting ${many ? 'them' : 'it'} off`,
      done: 'Cut off',
      note: `${was === 'passkey' ? 'The old passkey' : many ? 'They' : 'It'} can’t open this wallet anymore.`,
    }
  },
  leave: () => ({
    doing: 'Handing it over',
    done: 'Your address has left',
    note: 'Your new words open it now, in a wallet that takes extra signers. This device forgets it.',
  }),
}

/** What's wrong with a wallet, and what the one button for it says. */
export const STANDS: Record<'open' | 'loose' | 'renews' | 'left', { title: string; fix: string }> = {
  open: { title: 'A change isn’t finished', fix: 'Finish it' },
  loose: { title: 'Someone may still have a way in', fix: 'Shut them out' },
  /** Said with the day, where there is one. */
  renews: { title: 'Sending stops soon', fix: 'Renew now' },
  left: { title: 'This address has left', fix: 'A normal key opens it now, not Stillmine' },
}

/** A goodbye was signed and not finished, or calling it off didn't work yet. */
export const mayLeave = ({ want, id }: { want: Want; id?: string }) =>
  want.kind === 'leave' ? !!id : want.kind === 'renew' && want.heals === 'leaving'

/**
 * Why a change to the wallet stopped. `open`: Stellar shows it halfway, and it has to be finished. `leaving`: papers that
 * hand the address over are signed, and work until the account changes.
 */
export function changeStopped(
  { code, detail, open }: Reason & { open?: boolean },
  leaving = false,
): {
  title: string
  text: string
  /** Trying again can't help. */
  over?: boolean
} {
  if (open)
    return {
      title: 'Finish this now',
      text: 'The last change stopped halfway. Finish it, so nobody else can get in.',
    }
  if (code === 'busy' && detail === 'other-window') return { title: ELSEWHERE.title, text: ELSEWHERE.text }
  if (code === 'key-removed') return { title: 'This device was removed', text: `${FIX[code]}`, over: true }
  if (leaving && code !== 'too-little')
    return {
      title: 'It may still happen',
      text: 'Keep your new words. Your address could still go over to them.',
    }
  if (code === 'too-little') {
    const more = detail && /^[0-9]+$/.test(detail) ? showUnits(BigInt(detail), 'en-US') : undefined
    return {
      title: more ? `It needs ${more} XLM more` : 'It needs a little more XLM',
      text: `Stellar sets it aside. It stays yours.${leaving ? ' Keep your new words until this is done.' : ''}`,
    }
  }
  if (code === 'busy')
    return { title: 'It didn’t finish', text: 'Stellar didn’t answer in time. Nothing is lost.' }
  const fix = fixOf({ code, detail })
  return { title: 'Nothing changed', text: `${whyOf({ code, detail })}.${fix ? ` ${fix}` : ''}` }
}

/** Why an address they already have can't be done. Nothing on it was changed. */
export const STOP: Record<Stop, { title: string; text: string }> = {
  safe: {
    title: 'Already quantum-safe',
    text: 'This address has a new key, so the old one doesn’t open it anymore. Its passkey does.',
  },
  off: {
    title: 'This key is switched off',
    text: 'Another key controls this address now, so this one can’t change it. If you made it quantum-safe before, open it with your passkey.',
  },
  signers: {
    title: 'Someone else signs for it too',
    text: 'Another key can sign for this address. Remove it in the wallet that added it, then come back.',
  },
  limits: {
    title: 'This key isn’t enough',
    text: 'The address asks for more than this one key before it changes. We can’t do that yet.',
  },
  'makes-a-coin': {
    title: 'This address makes its own coin',
    text: 'Switching its key off would stop the coin too. Use an address that only holds your money.',
  },
  owes: {
    title: 'Pay back your loan first',
    text: 'This address borrowed money on Blend. Without its old key nobody could pay that back. Repay it there, then come back.',
  },
}

/** What to say about recovery words or a key as they're typed. `button` is what's missing, in two or three words. */
export function typedProblem(t: Typed, shown = true): { button: string; text?: string } | undefined {
  switch (t.is) {
    case 'nothing':
      return { button: 'Add your words' }
    case 'more':
      // Twelve can be all of them, or half. Pressing the button says it's all of them.
      if (t.count === 12 && !t.unfinished) return undefined
      return { button: t.count ? 'Add the rest' : 'Add the whole key' }
    case 'wrong-word':
      // Typed as dots, so it isn't written out under them either.
      return {
        button: `Check word ${t.at}`,
        text: `Word ${t.at}${shown ? `, “${t.word}”,` : ''} isn’t a recovery word.`,
      }
    case 'wrong-order':
      return {
        button: 'Check the order',
        text: `These are real words, but not in a wallet’s order, or one is wrong.${shown ? '' : ' Press Show to check them.'}`,
      }
    case 'too-many':
      return { button: 'Too many words', text: `That’s ${t.count} words. A wallet has 12 or 24.` }
    case 'address':
      return {
        button: 'Add your words',
        text: 'That’s the address, which anyone may see. We need its words, or the secret key that starts with S.',
      }
    case 'wrong-secret':
      return {
        button: 'Check the key',
        text: 'That isn’t a whole secret key. It starts with S and has 56 letters and numbers.',
      }
  }
}

const STILL_YOURS = 'Your money is safe, and your old words still work.'

/**
 * Why it stopped halfway with an address they already had. `again`: they have to look at it first. `short`: it needs
 * XLM, so the address has to be there to copy.
 */
export function stoppedBringing(
  why?: Reason,
  step?: string,
): { text: string; again?: boolean; short?: boolean } {
  const { code, detail } = why ?? {}
  if (detail === 'changed')
    return {
      text: 'Something new is on your address since you looked. Your old words still work. Type them again to see it.',
      again: true,
    }
  if (code === 'too-little') {
    const more = /^\d+$/.test(detail ?? '')
      ? `${fromUnits(BigInt(detail as string))} XLM more`
      : 'a little more XLM'
    return {
      text: `Send ${more} to this address, then carry on. Your money is safe, and your old words still work.`,
      short: true,
    }
  }
  if (detail && detail in STOP) return { text: STOP[detail as Stop].text, again: true }
  if (code === 'limit')
    return {
      text: `We’ve done all we can for today. ${step === 'locking' ? 'Your money is safe.' : STILL_YOURS} Carry on tomorrow.`,
    }
  if (detail === 'has-wallet')
    return {
      text: 'This passkey already looks after another address. Start again and make a new one.',
      again: true,
    }
  // No reason at all means nothing went wrong: the page was closed, or the computer slept.
  const what = why ? 'We didn’t get an answer in time.' : 'It closed before it finished.'
  // Once the last step may be out there, "your old words still work" could already be false.
  return {
    text:
      step === 'locking'
        ? `${what} We don’t know yet if your old key is off. Your money is safe either way.`
        : `${what} ${STILL_YOURS}`,
  }
}

/** The heading while something is on its way, and the quiet line under its steps. */
export const ON_ITS_WAY: Record<Look, { title: string; note?: string }> = {
  handing: { title: 'Sending' },
  offline: {
    title: 'Waiting for internet',
    note: 'Keep this open. It goes out if you’re back online within 2 minutes, or not at all.',
  },
  unsent: {
    title: 'Not sent yet',
    note: 'Our server isn’t answering. Keep this open while we try again.',
  },
  away: { title: 'Sending', note: 'You’re offline. It carries on without you. You can close this.' },
  waiting: { title: 'Sending', note: 'Takes under 10 seconds. You can close this.' },
  confirming: { title: 'Sending', note: 'Takes under 10 seconds. You can close this.' },
  slow: { title: 'Sending', note: 'Taking longer than usual. You can close this.' },
  still: {
    title: 'Still checking',
    note: 'Stellar hasn’t answered yet. Don’t send it again until we know. You can close this.',
  },
  passing: { title: 'Sending', note: 'One more step, about 5 seconds. You can close this.' },
  stuck: {
    title: 'They didn’t take it',
    note: 'It’s still yours. It comes back by itself within the hour.',
  },
  done: { title: 'Sent' },
  failed: { title: 'Didn’t go through' },
}

/** A payment through a one-time address takes two blocks more. */
export const TWO_STEPS = 'Takes about 15 seconds. You can close this.'

/** On the button while something is missing, and under the field when something is wrong. */
export function sendProblem(
  p: SendProblem,
  coin: string,
  borrows: bigint = HELPER.coin,
): { button: string; field?: 'to' | 'amount' | 'memo'; text?: string } {
  switch (p) {
    case 'no-address':
      return { button: 'Add an address' }
    case 'bad-address':
      return {
        button: 'Check the address',
        field: 'to',
        text: 'That isn’t a Stellar address. Check for a missing or wrong letter.',
      }
    case 'own-address':
      return { button: 'Use another address', field: 'to', text: 'That’s this wallet’s own address.' }
    case 'no-amount':
      return { button: 'Enter an amount' }
    case 'bad-amount':
      return {
        button: 'Enter an amount',
        field: 'amount',
        text: 'Use numbers, with up to 7 places after the point.',
      }
    case 'too-much':
      return { button: `Not enough ${coin}`, field: 'amount', text: `You don’t have that much ${coin}.` }
    case 'kept-back':
      return {
        button: `Not enough ${coin}`,
        field: 'amount',
        text: 'A little XLM must stay in the wallet. Use Max for the most you can send.',
      }
    case 'on-its-way':
      return {
        button: `Not enough ${coin}`,
        field: 'amount',
        text: `Some of your ${coin} is already on its way out. Use Max for the rest.`,
      }
    case 'opens-with-more':
      return {
        button: 'Send at least 1 XLM',
        field: 'amount',
        text: 'This address is new. Opening it takes at least 1 XLM.',
      }
    case 'must-open-first':
      return {
        button: 'Send XLM first',
        field: 'to',
        text: `This address is new. Send it 1 XLM first, then it can add ${coin}.`,
      }
    case 'needs-memo':
      return {
        button: 'Add the memo',
        field: 'memo',
        text: 'Copy it from the exchange’s deposit page. Without it, they can’t tell the money is yours.',
      }
    case 'bad-memo':
      return {
        button: 'Check the memo',
        field: 'memo',
        text: 'That’s too long. A memo has 28 letters at most.',
      }
    case 'two-memos':
      return {
        button: 'Remove the memo',
        field: 'memo',
        text: 'This address already has the number inside. It doesn’t need a memo.',
      }
    case 'needs-xlm':
      return {
        // Sending less leaves some over. With another coin there's nothing to lower, so they need to get some.
        button: coin === 'XLM' ? 'Not enough XLM' : 'Add XLM',
        field: 'amount',
        text: `Exchanges need ${showUnits(borrows, 'en-US')} XLM to spare. ${coin === 'XLM' ? 'Use Max for the most you can send.' : 'It all comes back.'}`,
      }
    case 'no-contract':
      return {
        button: 'Check the address',
        field: 'to',
        text: 'Nothing is there. Money sent to it would be lost.',
      }
    case 'would-be-stuck':
      return {
        button: 'Use another address',
        field: 'to',
        text: 'Money sent there could never come back out.',
      }
    case 'only-sends':
      return {
        button: 'Use another address',
        field: 'to',
        text: 'This exchange only pays out from here. Use the deposit address it shows you.',
      }
    case 'retired':
      return {
        button: 'Use another address',
        field: 'to',
        text: 'No longer used. Money sent here may be lost.',
      }
    case 'fraud':
      return {
        button: 'Use another address',
        field: 'to',
        text: 'People have reported this address for fraud.',
      }
    case 'ask-memo':
      return {
        button: 'Did they give you a memo?',
        field: 'memo',
        text: 'If they did, your money needs it to find you.',
      }
    case 'cannot-receive':
      return {
        button: `They can’t receive ${coin}`,
        field: 'to',
        text: `They haven’t added ${coin} yet. Send XLM, or ask them to add it.`,
      }
  }
}

export const PASSKEY: Record<PasskeyProblem, string> = {
  unsupported: 'This browser can’t make a passkey. Open Stillmine in Chrome or Safari.',
  'no-secret': 'That passkey can’t make a safe key. Try again, and save it on your phone instead.',
  cancelled: 'Cancelled. Nothing was sent.',
  'no-answer': 'The prompt never came back. Open this in a full tab.',
  'not-linked': 'Your phone is still checking that this app is ours. Try again in a minute.',
  'wrong-passkey': 'This isn’t the passkey for this wallet. Pick the one you made for it.',
  failed: 'That didn’t work. Try again.',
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
  | 'new-key'

/** What closing the passkey prompt meant depends on what was being asked. */
export const passkeyProblem = (p: PasskeyProblem, asked: Asked) => {
  if (p !== 'cancelled') return PASSKEY[p]
  return {
    make: 'Cancelled. No wallet was made.',
    protect: 'Cancelled. Nothing changed on your address.',
    undo: 'Cancelled. Nothing changed.',
    open: 'Cancelled.',
    unlock: 'Cancelled. Still locked.',
    pay: 'Cancelled. Nothing was sent.',
    'carry-on': 'Cancelled. Nothing changed.',
    change: 'Cancelled. Nothing changed.',
    'save-words': 'Cancelled. The words don’t work yet.',
    'new-key': 'Cancelled. No passkey was made.',
  }[asked]
}

/** "1 minute ago". Only for the last little while. */
export function ago(at: number, now: number): string {
  const m = Math.floor((now - at) / 60_000)
  return m < 1 ? 'a moment ago' : m === 1 ? '1 minute ago' : `${m} minutes ago`
}

export const short = (address: string) => `${address.slice(0, 4)}…${address.slice(-4)}`

/** Who it is, when we know for certain. Only ever by the whole address. */
export const called = (address: string) => (OURS.includes(address) ? 'Stillmine' : short(address))
