/** What a message says, in the language of the phone it goes to. It's read on a locked screen, so it's one glance long. */
import { LANGUAGES, type Language } from '@stillmine/core/say'

export type News =
  | { what: 'came'; amount: string; code: string; from: string }
  | { what: 'loan' }
  | { what: 'site'; name: string }

type Says = Record<News['what'], [title: string, text: string]>
/** `{a}`: the amount with its coin. `{w}`: who it's from, or which site. That can be long, and only the text may wrap. */
const WORDS: Record<Language, Says> = {
  en: {
    came: ['+{a}', 'From {w}'],
    loan: ['Some of your XLM may be sold soon', 'Put down more, or pay back some'],
    site: ['A site asks for something', '{w}: see what it would do, then decide.'],
  },
  es: {
    came: ['+{a}', 'De {w}'],
    loan: ['Parte de tus XLM puede venderse pronto', 'Deja más en garantía, o devuelve una parte'],
    site: ['Un sitio te pide algo', '{w}: mira qué haría y luego decide.'],
  },
  pt: {
    came: ['+{a}', 'De {w}'],
    loan: ['Parte dos seus XLM pode ser vendida em breve', 'Deixe mais em garantia, ou pague uma parte'],
    site: ['Um site pede algo', '{w}: veja o que isso faria e depois decida.'],
  },
  fr: {
    came: ['+{a}', 'De {w}'],
    loan: ['Une part de vos XLM risque d’être vendue', 'Mettez plus en garantie, ou remboursez'],
    site: ['Un site vous demande quelque chose', '{w} : regardez ce que ça ferait, puis décidez.'],
  },
  id: {
    came: ['+{a}', 'Dari {w}'],
    loan: ['Sebagian XLM Anda mungkin segera dijual', 'Jaminkan lebih banyak, atau bayar sebagian'],
    site: ['Sebuah situs meminta sesuatu', '{w}: lihat apa yang akan terjadi, lalu putuskan.'],
  },
  ar: {
    came: ['+{a}', 'من {w}'],
    loan: ['قد يُباع بعض XLM لديك قريبًا', 'ضع ضمانًا أكبر، أو سدّد جزءًا'],
    site: ['موقع يطلب شيئًا', '{w}: اطّلع على ما سيفعله، ثم قرّر.'],
  },
}

/** An amount or an address keeps its own order inside a sentence that runs the other way. */
const alone = (l: Language, text: string) => ('right' in LANGUAGES[l] ? `\u2066${text}\u2069` : text)
/** Read as text and never as a number, so no digit of it can change. */
const amountIn = (l: Language, amount: string) =>
  new Intl.NumberFormat(`${LANGUAGES[l].as}-u-nu-latn`, { maximumFractionDigits: 7 }).format(
    amount as `${number}`,
  )

export function saying(l: Language, n: News): { title: string; text: string } {
  const a = n.what === 'came' ? `${amountIn(l, n.amount)}\u00a0${n.code}` : ''
  const w = n.what === 'came' ? n.from : n.what === 'site' ? n.name : ''
  const [title, text] = WORDS[l][n.what].map((s) =>
    // Whatever somebody else chose is put in last and once, so nothing in it can be filled in again.
    s.replace('+{a}', () => alone(l, `+${a}`)).replace('{w}', () => alone(l, w)),
  ) as [string, string]
  return { title, text }
}
