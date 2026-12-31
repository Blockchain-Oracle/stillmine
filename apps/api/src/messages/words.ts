/** What a message says, in the language of the phone it goes to. It's read on a locked screen, so it's one glance long. */
import { priceIn } from '@stillmine/core/prefs'
import type { Went } from '@stillmine/core/rounds/check'
import { LANGUAGES, type Language } from '@stillmine/core/say'

export type News =
  | { what: 'came'; amount: string; code: string; from: string }
  /** `fall`: how much cheaper Lumens can still get before some are sold, as a part of what they cost. */
  | { what: 'loan'; fall: number }
  | { what: 'site'; name: string }
  /** `now`: what it costs. `said`: what they typed. Both written in their money already. */
  | { what: 'price'; name: string; now: string; said: string }
  /** A round they were in. `units`: what they won or lost, or what came back, in the dollar's smallest parts. */
  | { what: 'round'; how: How; went: Went; name: string; units: bigint }
  /** One that closed by itself. `units`: what it won, or lost below nothing. */
  | { what: 'ended'; why: Why; name: string; long: boolean; units: bigint }
  /** One whose end is close. `ends`: at which price, in dollars. That's what the market counts in. */
  | { what: 'near'; last: boolean; name: string; long: boolean; ends: number }
export type Why = 'stop' | 'profit' | 'end'
export type How = 'won' | 'lost' | 'back'

type Says = Record<Exclude<News['what'], 'round' | 'ended' | 'near'>, [title: string, text: string]>
/** `{a}`: the amount with its coin. `{n}`: what it costs now, and `{s}` what they asked for. `{w}`: who it's from, or which site or coin. That can be long, and only the text may wrap. */
const WORDS: Record<Language, Says> = {
  en: {
    came: ['+{a}', 'From {w}'],
    loan: [
      'Lumens can fall only {n} more',
      'Then some of yours are sold for your loan. Add more, or pay back.',
    ],
    site: ['A site asks for something', '{w}: see what it would do, then decide.'],
    price: ['{w} is at {n}', 'You asked to know at {s}'],
  },
  es: {
    came: ['+{a}', 'De {w}'],
    loan: [
      'Lumens solo puede bajar un {n} más',
      'Después se vende parte de los tuyos por tu préstamo. Añade más o devuelve.',
    ],
    site: ['Un sitio te pide algo', '{w}: mira qué haría y luego decide.'],
    price: ['{w} está en {n}', 'Pediste que te avisáramos en {s}'],
  },
  pt: {
    came: ['+{a}', 'De {w}'],
    loan: [
      'Lumens só pode cair mais {n}',
      'Depois, parte dos seus é vendida pelo seu empréstimo. Adicione mais ou pague.',
    ],
    site: ['Um site pede algo', '{w}: veja o que isso faria e depois decida.'],
    price: ['{w} está em {n}', 'Você pediu para saber em {s}'],
  },
  fr: {
    came: ['+{a}', 'De {w}'],
    loan: [
      'Lumens ne peut plus baisser que de {n}',
      'Ensuite, une part des vôtres est vendue pour votre prêt. Ajoutez-en ou remboursez.',
    ],
    site: ['Un site vous demande quelque chose', '{w} : regardez ce que ça ferait, puis décidez.'],
    price: ['{w} est à {n}', 'Vous vouliez le savoir à {s}'],
  },
  id: {
    came: ['+{a}', 'Dari {w}'],
    loan: [
      'Lumens hanya boleh turun {n} lagi',
      'Setelah itu sebagian milik Anda dijual untuk pinjaman. Tambah, atau lunasi.',
    ],
    site: ['Sebuah situs meminta sesuatu', '{w}: lihat apa yang akan terjadi, lalu putuskan.'],
    price: ['{w} kini {n}', 'Anda minta diberi tahu di {s}'],
  },
  ar: {
    came: ['+{a}', 'من {w}'],
    loan: ['يمكن أن تنخفض Lumens بنسبة {n} فقط', 'بعدها يُباع جزء مما لديك لسداد قرضك. أضف المزيد أو سدّد.'],
    site: ['موقع يطلب شيئًا', '{w}: اطّلع على ما سيفعله، ثم قرّر.'],
    price: ['{w} الآن عند {n}', 'طلبت أن نخبرك عند {s}'],
  },
}

/** How a round went. `{a}`: dollars. `{w}`: its coin. */
const ROUNDS: Record<Language, Record<How | 'up' | 'down' | 'none', string>> = {
  en: {
    won: 'You won {a}',
    lost: 'You lost {a}',
    back: 'You got your {a} back',
    up: '{w} went up',
    down: '{w} went down',
    none: 'Nobody won on {w}',
  },
  es: {
    won: 'Ganaste {a}',
    lost: 'Perdiste {a}',
    back: 'Te devolvimos {a}',
    up: '{w} subió',
    down: '{w} bajó',
    none: 'Nadie ganó con {w}',
  },
  pt: {
    won: 'Você ganhou {a}',
    lost: 'Você perdeu {a}',
    back: 'Você recebeu {a} de volta',
    up: '{w} subiu',
    down: '{w} caiu',
    none: 'Ninguém ganhou com {w}',
  },
  fr: {
    won: 'Vous avez gagné {a}',
    lost: 'Vous avez perdu {a}',
    back: 'Vos {a} sont de retour',
    up: '{w} a fini plus haut',
    down: '{w} a fini plus bas',
    none: 'Personne n’a gagné sur {w}',
  },
  id: {
    won: 'Anda menang {a}',
    lost: 'Anda kalah {a}',
    back: '{a} Anda kembali',
    up: '{w} naik',
    down: '{w} turun',
    none: 'Tidak ada yang menang di {w}',
  },
  ar: {
    won: 'ربحت {a}',
    lost: 'خسرت {a}',
    back: 'عاد إليك {a}',
    up: 'ارتفع {w}',
    down: 'انخفض {w}',
    none: 'لم يربح أحد في {w}',
  },
}

/** Long and short. `{t}`: the trade by its name. `{a}`: what it won or lost, with its sign. `{n}`: the price it ends at. */
/** Never rounded up: it's how far away the end is. */
const partIn = (l: Language, part: number) =>
  alone(
    l,
    new Intl.NumberFormat(l, { style: 'percent', maximumFractionDigits: 0, roundingMode: 'floor' }).format(
      Math.max(0, part),
    ),
  )
const TRADES: Record<Language, Record<'long' | 'short' | 'on' | 'near' | 'close' | 'do' | Why, string>> = {
  en: {
    ...{ long: '{w} long', short: '{w} short', on: '{a} on your {t}' },
    ...{ profit: 'Your take profit closed it', stop: 'Your stop loss closed it' },
    end: 'It reached its liquidation price',
    ...{ near: 'Your {t} is halfway to its end', close: 'Your {t} is close to its end' },
    do: 'It ends at {n}. Add money or close it.',
  },
  es: {
    ...{ long: 'long de {w}', short: 'short de {w}', on: '{a} en tu {t}' },
    ...{ profit: 'Se cerró con tu take profit', stop: 'Se cerró con tu stop loss' },
    end: 'Llegó a su precio de liquidación',
    ...{ near: 'Tu {t} está a mitad de camino de su fin', close: 'Tu {t} está cerca de su fin' },
    do: 'Termina en {n}. Añade dinero o ciérralo.',
  },
  pt: {
    ...{ long: 'long de {w}', short: 'short de {w}', on: '{a} no seu {t}' },
    ...{ profit: 'Seu take profit o fechou', stop: 'Seu stop loss o fechou' },
    end: 'Chegou ao preço de liquidação',
    ...{ near: 'Seu {t} está na metade do caminho até o fim', close: 'Seu {t} está perto do fim' },
    do: 'Termina em {n}. Adicione dinheiro ou feche.',
  },
  fr: {
    ...{ long: 'long {w}', short: 'short {w}', on: '{a} sur votre {t}' },
    ...{ profit: 'Votre take profit l’a clôturé', stop: 'Votre stop loss l’a clôturé' },
    end: 'Il a atteint son prix de liquidation',
    ...{ near: 'Votre {t} est à mi-chemin de sa fin', close: 'Votre {t} est proche de sa fin' },
    do: 'Il se termine à {n}. Ajoutez de l’argent ou fermez-le.',
  },
  id: {
    ...{ long: 'long {w}', short: 'short {w}', on: '{a} di {t} Anda' },
    ...{ profit: 'Ditutup oleh take profit Anda', stop: 'Ditutup oleh stop loss Anda' },
    end: 'Harga likuidasinya tercapai',
    ...{ near: '{t} Anda sudah setengah jalan menuju akhir', close: '{t} Anda hampir berakhir' },
    do: 'Berakhir di {n}. Tambah uang atau tutup.',
  },
  ar: {
    ...{ long: 'صفقة شراء {w}', short: 'صفقة بيع {w}', on: '{a} في {t}' },
    ...{ profit: 'أغلقها جني الأرباح الذي حددته', stop: 'أغلقها وقف الخسارة الذي حددته' },
    end: 'بلغت سعر التصفية',
    ...{ near: '{t}: قطعت نصف الطريق إلى نهايتها', close: '{t}: اقتربت من نهايتها' },
    do: 'تنتهي عند {n}. أضف مالًا أو أغلقها.',
  },
}

/** An amount or an address keeps its own order inside a sentence that runs the other way. */
const alone = (l: Language, text: string) => ('right' in LANGUAGES[l] ? `\u2066${text}\u2069` : text)
/** Read as text and never as a number, so no digit of it can change. */
const amountIn = (l: Language, amount: string) =>
  new Intl.NumberFormat(`${LANGUAGES[l].as}-u-nu-latn`, { maximumFractionDigits: 7 }).format(
    amount as `${number}`,
  )

/** Dollars, with cents only when there are any. `signed`: a plus stands there too. */
const dollarsIn = (l: Language, units: bigint, signed = false) => {
  const cents = units / 100_000n
  const digits = cents % 100n ? 2 : 0
  return new Intl.NumberFormat(`${LANGUAGES[l].as}-u-nu-latn`, {
    ...{ style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol' },
    ...{ minimumFractionDigits: digits, maximumFractionDigits: digits },
    ...(signed && { signDisplay: 'exceptZero' as const }),
  }).format(Number(cents) / 100)
}

const endIn = (l: Language, usd: number) =>
  priceIn(
    usd,
    { style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol' },
    `${LANGUAGES[l].as}-u-nu-latn`,
  )

export function saying(l: Language, n: News): { title: string; text: string } {
  if (n.what === 'round') {
    const its = ROUNDS[l]
    return {
      title: its[n.how].replace('{a}', () => alone(l, dollarsIn(l, n.units))),
      text: its[n.went === 'back' ? 'none' : n.went].replace('{w}', () => alone(l, n.name)),
    }
  }
  if (n.what === 'ended' || n.what === 'near') {
    const its = TRADES[l]
    const it = its[n.long ? 'long' : 'short'].replace('{w}', () => alone(l, n.name))
    const [title, text] = n.what === 'ended' ? [its.on, its[n.why]] : [its[n.last ? 'close' : 'near'], its.do]
    return {
      title: title
        .replace('{a}', () => alone(l, n.what === 'ended' ? dollarsIn(l, n.units, true) : ''))
        .replace('{t}', () => it),
      text: text.replace('{n}', () => alone(l, n.what === 'near' ? endIn(l, n.ends) : '')),
    }
  }
  const a = n.what === 'came' ? `${amountIn(l, n.amount)}\u00a0${n.code}` : ''
  const w = n.what === 'came' ? n.from : n.what === 'loan' ? '' : n.name
  const [now, said] =
    n.what === 'price' ? [n.now, n.said] : n.what === 'loan' ? [partIn(l, n.fall), ''] : ['', '']
  const [title, text] = WORDS[l][n.what].map((s) =>
    s
      .replace('+{a}', () => alone(l, `+${a}`))
      .replace('{n}', () => alone(l, now))
      .replace('{s}', () => alone(l, said))
      // Whatever somebody else chose is put in last and once, so nothing in it can be filled in again.
      .replace('{w}', () => alone(l, w)),
  ) as [string, string]
  return { title, text }
}
