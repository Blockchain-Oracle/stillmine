/**
 * `/messages.js` of the website: what says our messages while it's closed. The extension runs the same function in its
 * background, so there's one of it.
 */
import { saysMessages } from '../packages/ui/src/wallet/messages/program.ts'

/** Where the wallet is on this address: all of it, or what's under /app. */
const at = `new URL(registration.scope).pathname.replace(/\\/$/, '')`
export const messagesProgram = `(${saysMessages.toString()})({ page: ${at}, pages: [${at}], icon: '/touch.png' })\n`
