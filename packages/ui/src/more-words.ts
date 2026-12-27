import type { Messages } from '@lingui/core'
import type { Language } from '@stillmine/core/say'

/** Sentences only one of our apps says. A browser has none. The phone's app puts its own here. */
export const more: ((l: Language) => Promise<{ messages: Messages }>) | undefined = undefined
