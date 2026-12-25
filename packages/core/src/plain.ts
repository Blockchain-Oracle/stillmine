/**
 * For a place with no language files, such as the phone app: sentences are read as they're written in the code. The web
 * and the extension never load this. Their files are read once, when they're built.
 */
import { i18n } from '@lingui/core'
import { compileMessage } from '@lingui/message-utils/compileMessage'

export const readAsWritten = () => i18n.setMessagesCompiler(compileMessage)
