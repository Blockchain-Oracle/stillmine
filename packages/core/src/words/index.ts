/** What the wallet says. One place, so every surface uses the same words. */

import { OURS } from '../config/index.ts'
import type { Look, ReasonCode } from '../flow/action.ts'
import type { PasskeyProblem } from '../keys/passkey.ts'
import type { SendProblem } from '../send/check.ts'

/** Beside "Why", after something didn't go through. */
export const WHY: Record<ReasonCode, string> = {
  'too-little': 'Not enough left',
  'opens-with-more': 'New addresses need 1 XLM',
  'not-accepted': 'They can’t receive this coin',
  blocked: 'This coin’s issuer blocked it',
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
  'key-removed': 'Use a device that still has a key to this wallet.',
  busy: 'Try again in a minute.',
  limit: 'Try again in a minute.',
}

/** Why making a wallet stopped. Whatever it was, nothing is lost. */
export const stopped = (code?: ReasonCode) =>
  code === 'limit'
    ? 'That’s every new wallet we can open for you today. Carry on tomorrow.'
    : code === 'busy'
      ? 'We didn’t get an answer in time. Nothing is lost.'
      : code === 'not-allowed'
        ? 'This passkey already has a wallet. Start again, then open it.'
        : 'Nothing is lost. Carry on from here.'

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
  waiting: { title: 'Sending', note: 'Takes under 10 seconds. You can close this.' },
  confirming: { title: 'Sending', note: 'Takes under 10 seconds. You can close this.' },
  slow: { title: 'Sending', note: 'Taking longer than usual. You can close this.' },
  still: {
    title: 'Still checking',
    note: 'Stellar hasn’t answered yet. Don’t send it again until we know. You can close this.',
  },
  done: { title: 'Sent' },
  failed: { title: 'Didn’t go through' },
}

/** On the button while something is missing, and under the field when something is wrong. */
export function sendProblem(
  p: SendProblem,
  coin: string,
): { button: string; field?: 'to' | 'amount'; text?: string } {
  switch (p) {
    case 'no-address':
      return { button: 'Add an address' }
    case 'bad-address':
      return {
        button: 'Check the address',
        field: 'to',
        text: 'That isn’t a Stellar address. Check for a missing or wrong letter.',
      }
    case 'other-kind':
      return {
        button: 'Can’t send there yet',
        field: 'to',
        text: 'Stillmine can only pay addresses that start with G for now.',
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
        button: 'Can’t send there yet',
        field: 'to',
        text: 'This address needs a memo, the number that tells an exchange the money is yours. Stillmine can’t add one yet, and without it the money could be lost.',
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
  'wrong-passkey': 'This isn’t the passkey for this wallet.',
  failed: 'That didn’t work. Try again.',
}

/** What closing the passkey prompt meant depends on what was being asked. */
export const passkeyProblem = (p: PasskeyProblem, asked: 'make' | 'open' | 'unlock' | 'pay' | 'carry-on') => {
  if (p !== 'cancelled') return PASSKEY[p]
  return {
    make: 'Cancelled. No wallet was made.',
    open: 'Cancelled.',
    unlock: 'Cancelled. Still locked.',
    pay: 'Cancelled. Nothing was sent.',
    'carry-on': 'Cancelled. Nothing changed.',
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
