/** Everyone we can send through, as this server is set up. */
import type { PhoneKind } from '@stillmine/core/server'
import { apple, google, type Send, simulator } from './send.ts'
import { browsers } from './web.ts'

const env = process.env
/**
 * Without a key from Apple or Google, phones of that kind hear nothing, and the app doesn't offer it. A browser needs only
 * a key of our own.
 */
export function senders(): Partial<Record<PhoneKind, Send>> {
  const { APPLE_KEY: key, APPLE_KEY_ID: id, APPLE_TEAM: team, GOOGLE_KEY } = env
  const web = browsers()
  if (env.MESSAGES === 'simulator') return { ios: simulator, web }
  return {
    web,
    ...(key && id && team && { ios: apple({ key, id, team, host: env.APPLE_HOST ?? 'api.push.apple.com' }) }),
    ...(GOOGLE_KEY && { android: google(GOOGLE_KEY) }),
  }
}
