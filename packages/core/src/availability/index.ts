/**
 * Everything that can be impossible, once: what it's called, what to do about it, and the screen that says so. The words
 * themselves are in `words`, so there's only ever one way to say each. A test fails when one has no words or no screen.
 */
import { FIX, PASSKEY, STANDS, STOP, sendProblem, WHY } from '../words/index.ts'

export interface Not {
  says: string
  /** What the person can do. */
  fix: string
  /** The states that show it, by their names on the page of states. */
  on?: string[]
  /** Its screens come with this stage. */
  later?: string
}

const typed = (p: Parameters<typeof sendProblem>[0], coin = 'USDC') => {
  const { button, text = '' } = sendProblem(p, coin)
  return { says: text || button, fix: button }
}
const why = (c: keyof typeof WHY) => ({ says: WHY[c], fix: FIX[c] ?? 'Try again' })

export const NOTS: Record<string, Not> = {
  'no-prf': { says: PASSKEY['no-secret'], fix: 'Save it on your phone', on: ['start-no-safe-key'] },
  'no-passkeys': { says: PASSKEY.unsupported, fix: 'Open it in Chrome or Safari', on: ['start-unsupported'] },
  'wrong-passkey': { says: PASSKEY['wrong-passkey'], fix: 'Pick the right one', on: ['start-check-wrong'] },
  'not-protected': {
    says: 'Your old key can still move money',
    fix: 'Get quantum-safe',
    on: ['home-old-key'],
  },
  'needs-xlm': { says: WHY['too-little'], fix: 'Receive XLM', on: ['brought-stopped-little'] },
  'shared-account': { says: STOP.signers.text, fix: STOP.signers.title, on: ['bring-stop-signers'] },
  'old-permission': { says: 'Someone can still take money', fix: 'End it', on: ['bring-changes-open'] },
  'other-window': {
    says: 'Open in another window',
    fix: 'Wait, it carries on here',
    on: ['brought-stopped-window'],
  },
  'stopped-halfway': { says: 'It stopped halfway', fix: 'Carry on', on: ['start-stopped'] },
  'half-changed': { says: STANDS.open.title, fix: STANDS.open.fix, on: ['protect-hub-open'] },
  'renew-soon': { says: STANDS.renews.title, fix: STANDS.renews.fix, on: ['protect-hub-renews'] },
  ended: { ...why('renew'), on: ['review-renew'] },
  removed: { ...why('key-removed'), on: ['home-removed'] },
  'no-address': { ...typed('bad-address'), on: ['send-who-wrong'] },
  'own-address': { ...typed('own-address'), on: ['send-who-self'] },
  'memo-needed': { ...typed('needs-memo'), on: ['send-memo'] },
  'memo-maybe': { ...typed('ask-memo'), on: ['send-memo-maybe'] },
  'only-sends': { ...typed('only-sends'), on: ['send-who-only-sends'] },
  retired: { ...typed('retired'), on: ['send-who-retired'] },
  reported: { ...typed('fraud'), on: ['send-who-fraud'] },
  'looks-alike': { says: 'It only looks familiar', fix: 'Compare them', on: ['send-who-alike'] },
  'name-moved': { says: 'This name leads somewhere new', fix: 'Ask them', on: ['send-who-moved'] },
  'no-name': { says: 'Nobody has that name', fix: 'Check it', on: ['send-who-no-name'] },
  'no-contract': { ...typed('no-contract'), on: ['send-who-nothing-there'] },
  stuck: { ...typed('would-be-stuck'), on: ['send-who-stuck'] },
  'new-address': { ...typed('opens-with-more'), on: ['send-amount-new-address'] },
  'cant-receive-coin': { ...typed('cannot-receive'), on: ['send-amount-cannot-receive'] },
  'not-enough': { ...typed('too-much'), on: ['send-amount-too-much'] },
  'keep-minimum': { ...typed('kept-back', 'XLM'), on: ['send-amount-kept-back'] },
  'on-its-way': { ...typed('on-its-way'), on: ['send-amount-on-its-way'] },
  'borrows-xlm': { ...typed('needs-xlm'), on: ['send-amount-borrows'] },
  'just-sent': { says: 'You sent the same amount here', fix: 'Send again, or cancel', on: ['review-twice'] },
  busy: { ...why('busy'), on: ['sending-failed-busy'] },
  offline: { says: 'You’re offline', fix: 'You can send when you’re back', on: ['send-amount-offline'] },
  halfway: { says: 'They didn’t take it', fix: 'Finish it, or bring it back', on: ['sending-stuck'] },
  'coin-not-ready': { says: 'This address can’t hold it yet', fix: 'Add the coin', on: ['coin-found'] },
  'coin-asks': { says: 'Its maker decides who may have it', fix: 'Ask them', on: ['coin-ask-maker'] },
  'each-holder': { ...why('each-holder'), on: ['review-each-holder'] },
  'item-locked': {
    says: 'Sending isn’t turned on for this one',
    fix: 'Turn on sending',
    on: ['item-locked'],
  },
  'item-gone': { says: 'It’s not in this wallet', fix: 'See Activity', on: ['item-gone'] },
  'link-cant': { says: 'This link asks for something we don’t do', fix: 'Go back', on: ['link-cannot'] },
  'link-elsewhere': { says: 'This is for the other network', fix: 'Switch', on: ['link-other-network'] },
  'no-guard-there': {
    says: 'That server is on another network',
    fix: 'Use another server',
    on: ['network-other'],
  },
  'own-server-down': {
    says: 'Your server isn’t answering',
    fix: 'Go back to ours',
    on: ['home-own-server-down', 'home-own-server-first'],
  },
  'not-on-mainnet': { says: 'Not open yet', fix: 'Use the test network', on: ['network-page'] },
  trouble: { says: 'Stellar has a problem right now', fix: 'Your money is safe', on: ['home-trouble'] },
  locked: { says: 'Stillmine is locked', fix: 'Unlock', on: ['start-locked'] },
  'no-route': {
    says: 'Nobody trades these two right now',
    fix: 'Try less, or another coin',
    on: ['swap-no-route', 'swap-check-no-route', 'swapping-no-route'],
  },
  'price-moved': { says: 'The price moved', fix: 'See the new price', on: ['swapping-moved'] },
  'pool-full': { ...why('pool-full'), on: ['borrow-full', 'borrow-check-full'] },
  'pool-paused': { ...why('pool-closed'), on: ['earn-paused', 'lend-paused', 'borrow-paused'] },
  'pool-no-price': { ...why('no-price'), on: ['borrow-no-price'] },
  'needs-more-down': {
    says: 'That takes more XLM than you have',
    fix: 'Borrow less',
    on: ['borrow-too-much'],
  },
  'just-short': {
    says: 'Paying it all back takes a speck more than was owed',
    fix: 'Pay back a little less, or add some first',
    on: ['pay-back-just-short'],
  },
  'still-owed': { says: 'Some has to stay while you owe', fix: 'Pay back first', on: ['take-back-too-much'] },
  'close-to-sale': {
    says: 'Some of your XLM may be sold soon',
    fix: 'Put down more, or pay back some',
    on: ['home-loan-close', 'earn-loan-close'],
  },
  'one-first': { ...why('one-first'), on: ['lend-one-first'] },
  'reward-left': {
    says: 'The pool still has a reward for you',
    fix: 'Collect it, or leave it there',
    on: ['leave-reward'],
  },
  'in-pool': {
    says: 'Money is still in the pool',
    fix: 'Pay back, and take the rest out',
    on: ['leave-in-pool', 'leave-in-pool-late'],
  },
  'session-ended': { says: 'This app’s time is up', fix: 'Allow 10 more minutes', later: 'S09' },
  'app-cant': { says: 'This app needs something we can’t give', fix: 'Do it inside Stillmine', later: 'S09' },
}
