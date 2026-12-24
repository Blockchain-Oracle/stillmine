/** What the wallet says. One place, so every surface uses the same words. */

import type { ReasonCode } from '../flow/action.ts'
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
  other: 'Stellar refused it',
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
    case 'cannot-receive':
      return {
        button: `They can’t receive ${coin}`,
        field: 'to',
        text: `They haven’t added ${coin} yet. Send XLM, or ask them to add it.`,
      }
  }
}

export const PASSKEY: Record<PasskeyProblem, string> = {
  unsupported: 'This device can’t make a passkey here.',
  'no-secret': 'This browser’s passkey can’t make a safe key. Use your phone, or another passkey.',
  cancelled: 'Cancelled. Nothing was sent.',
  'no-answer': 'The prompt never came back. Open this in a full tab.',
  'not-linked': 'Your phone is still checking that this app is ours. Try again in a minute.',
  'wrong-passkey': 'This isn’t the passkey for this wallet.',
  failed: 'That didn’t work. Try again.',
}

export const short = (address: string) => `${address.slice(0, 4)}…${address.slice(-4)}`
