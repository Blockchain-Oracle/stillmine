/** A language's logo: a round flag. Arabic's says so in Arabic, because it's spoken in more than twenty countries. */
import type { Language } from '@stillmine/core/say'
import ar from './arabic.svg'
import pt from './br.svg'
import es from './es.svg'
import fr from './fr.svg'
import en from './gb.svg'
import id from './id.svg'

export const SPOKEN: Record<Language, string> = { en, es, pt, fr, id, ar }
