/**
 * `/messages.js` of the website: what says our messages while it's closed. The extension runs the same function in its
 * background, so there's one of it.
 */
import { saysMessages } from '../packages/ui/src/wallet/messages/program.ts'

const site = { page: '/app', pages: ['/app'], icon: '/touch.png' }
export const messagesProgram = `(${saysMessages.toString()})(${JSON.stringify(site)})\n`
