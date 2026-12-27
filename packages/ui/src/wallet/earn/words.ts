/** What lending and borrowing are called, in a list, on a button and on their own page. */
import { t } from '@lingui/core/macro'
import type { Earn } from '@stillmine/core/flow'

export type Does = Earn['does']
type Words = Record<Does, string>

/** On a button, and as the name of the page. */
export const DO: Words = {
  get lend() {
    return t`Lend`
  },
  get 'take-out'() {
    return t`Take out`
  },
  get borrow() {
    return t`Borrow`
  },
  get 'pay-back'() {
    return t`Pay back`
  },
  get 'put-down'() {
    return t({ message: 'Put down', context: 'A button: leave XLM with the pool, to stand behind a loan' })
  },
  get 'take-back'() {
    return t`Take back`
  },
  get collect() {
    return t`Collect`
  },
}

/** Under a round button, where three of them share the smallest screen. */
export const act = (does: Does) =>
  does === 'borrow'
    ? t({ message: 'Borrow', context: 'One or two short words, under a round button' })
    : does === 'pay-back'
      ? t({ message: 'Pay back', context: 'One or two short words, under a round button' })
      : does === 'take-back'
        ? t({ message: 'Take back', context: 'One or two short words, under a round button' })
        : DO[does]

/** While it's happening. */
export const DOING: Words = {
  get lend() {
    return t`Lending`
  },
  get 'take-out'() {
    return t`Taking it out`
  },
  get borrow() {
    return t`Borrowing`
  },
  get 'pay-back'() {
    return t`Paying back`
  },
  get 'put-down'() {
    return t`Putting it down`
  },
  get 'take-back'() {
    return t`Taking it back`
  },
  get collect() {
    return t`Collecting`
  },
}

/** Once it's over. */
export const DID: Words = {
  get lend() {
    return t`Lent`
  },
  get 'take-out'() {
    return t`Taken out`
  },
  get borrow() {
    return t`Borrowed`
  },
  get 'pay-back'() {
    return t`Paid back`
  },
  get 'put-down'() {
    return t({ message: 'Put down', context: 'It’s done: XLM now stands behind a loan' })
  },
  get 'take-back'() {
    return t`Taken back`
  },
  get collect() {
    return t`Collected`
  },
}

/** Over the amount, before it's done. */
export const YOU: Words = {
  get lend() {
    return t`You lend`
  },
  get 'take-out'() {
    return t`You take out`
  },
  get borrow() {
    return t`You borrow`
  },
  get 'pay-back'() {
    return t`You pay back`
  },
  get 'put-down'() {
    return t`You put down`
  },
  get 'take-back'() {
    return t`You take back`
  },
  get collect() {
    return t`You collect`
  },
}

/** On the slide, the last thing before the passkey. */
export const SLIDE: Words = {
  get lend() {
    return t`Slide to lend`
  },
  get 'take-out'() {
    return t`Slide to take it out`
  },
  get borrow() {
    return t`Slide to borrow`
  },
  get 'pay-back'() {
    return t`Slide to pay back`
  },
  get 'put-down'() {
    return t`Slide to put it down`
  },
  get 'take-back'() {
    return t`Slide to take it back`
  },
  get collect() {
    return t`Slide to collect`
  },
}
