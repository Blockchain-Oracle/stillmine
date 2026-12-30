/**
 * What's on the one list, and where each price comes from. Anyone can call a coin BTC, so a coin of Stellar's stands
 * here with its maker's address, looked up in the maker's own file on the web (30 December 2026).
 */
import { USDC } from '@stillmine/core/config'
import type { Kind } from '@stillmine/core/market'

export interface Known {
  id: string
  name: string
  code: string
  kind: Kind
  tint: string
  /** Its name on the big open order book. That's where its price comes from. */
  book?: string
  /** The book counts this many of it as one. */
  per?: number
  /** The book says what a dollar costs in it, and not what it costs in dollars. */
  turned?: true
  on?: string
  by?: string
  /** When its maker first gave one out, in seconds. */
  since?: number
  /**
   * The most it ever cost in dollars, where somebody still knows it. Our own days raise it by themselves. Read on 29
   * December 2026 from the public record's own page of each coin.
   */
  ever?: number
  /** Its maker says a real one lies behind each, as it stands on their site. */
  one?: true
  /** The money it stands for, as Reflector names it: a second opinion on its price. */
  worth?: string
}

const here = (
  ...[code, name, kind, tint, issuer, by, since, worth]: [
    string,
    string,
    Kind,
    string,
    string,
    string,
    number,
    string?,
  ]
): Known => ({ id: `${code}:${issuer}`, name, code, kind, tint, on: `${code}:${issuer}`, by, since, worth })
const book = (
  ...[id, name, kind, tint, from, more]: [string, string, Kind, string, string?, Partial<Known>?]
): Known => ({ id, name, code: id, kind, tint, book: from ?? id, ...more })

/** Bitcoin, Ether and Solana from the big order book's own days, the others from Stellar's trades. */
const EVER: Record<string, number> = {
  XLM: 0.8480941,
  AQUA: 0.0207622,
  USDC: 1.019097,
  EURC: 1.37406,
  SHX: 0.034265,
  CETES: 0.0979401,
  KALE: 2.86977,
}

const ULTRA = {
  BTC: 'GDPJALI4AZKUU2W426U5WKMAT6CN3AJRPIIRYR2YM54TL2GDWO5O2MZM',
  ETH: 'GBFXOHVAS43OIWNIO7XLRJAHT3BICFEIKOJLZVXNT572MISM4CMGSOCC',
}
const ETHERFUSE = 'GCRYUGD5NVARGXT56XEZI5CIFCQETYHAPQQTHO2O3IQZTHDH4LATMYWC'

const LIST: readonly Known[] = [
  book('BTC', 'Bitcoin', 'coin', '#f7931a', 'BTC', {
    on: `BTC:${ULTRA.BTC}`,
    by: 'ultracapital.xyz',
    one: true,
    since: 1619096705,
  }),
  book('ETH', 'Ether', 'coin', '#627eea', 'ETH', {
    on: `ETH:${ULTRA.ETH}`,
    by: 'ultracapital.xyz',
    one: true,
    since: 1619096907,
  }),
  book('native', 'Lumens', 'coin', '#e9b600', 'XLM', { code: 'XLM', on: 'native', by: 'stellar.org' }),
  book('SOL', 'Solana', 'coin', '#9945ff'),
  book('XRP', 'XRP', 'coin', '#5b6b7b'),
  book('DOGE', 'Dogecoin', 'coin', '#c2a633'),
  book('HYPE', 'Hyperliquid', 'coin', '#3fb8a0'),
  book('BNB', 'BNB', 'coin', '#f0b90b'),
  book('ADA', 'Cardano', 'coin', '#2b5fd9'),
  book('LINK', 'Chainlink', 'coin', '#2a5ada'),
  book('ZEC', 'Zcash', 'coin', '#e8a93a'),
  book('LTC', 'Litecoin', 'coin', '#345d9d'),
  book('TRX', 'TRON', 'coin', '#eb0029'),
  book('BCH', 'Bitcoin Cash', 'coin', '#0ac18e'),
  {
    ...here(
      'USDC',
      'USDC',
      'coin',
      '#2775ca',
      USDC.mainnet.split(':')[1] as string,
      'circle.com',
      1611161688,
    ),
    worth: 'USD',
  },
  here(
    'PYUSD',
    'PayPal USD',
    'coin',
    '#0070e0',
    'GDQE7IXJ4HUHV6RQHIUPRJSEZE4DRS5WY577O2FY6YQ5LVWZ7JZTU2V5',
    'paxos.com',
    1754493133,
    'USD',
  ),
  here(
    'USDT0',
    'USDT0',
    'coin',
    '#00805e',
    'GATISXX6BZ6NC7IKQBY37CJD4SOZL3CYZJWXEDG6JVIY4WBS6KXJHN6Q',
    'usdt0.to',
    1784666615,
    'USD',
  ),
  here(
    'USDGLO',
    'Glo Dollar',
    'coin',
    '#24e5df',
    'GBBS25EGYQPGEZCGCFBKG4OAGFXU6DSOQBGTHELLJT3HZXZJ34HWS6XV',
    'glodollar.org',
    1704736163,
    'USD',
  ),
  here(
    'AQUA',
    'AQUA',
    'coin',
    '#872ab0',
    'GBNZILSTVQZ4R7IKQDGHYGY2QXL5QOFJYQMXPKWRRM5PAV7Y4M67AQUA',
    'aqua.network',
    1620331559,
  ),
  here(
    'SHX',
    'Stronghold',
    'coin',
    '#0937a8',
    'GDSTRSHXHGJ7ZIVRBXEYE5Q74XUVCUSEKEBR7UCHEUUEK72N7I7KJ6JH',
    'stronghold.co',
    1545437360,
  ),
  here(
    'VELO',
    'Velo',
    'coin',
    '#6a6a66',
    'GDM4RQUQQUVSKQA7S6EM7XBZP3FCGH4Q7CL6TABQ7B2BEJ5ERARM2M5M',
    'velo.org',
    1601266688,
  ),
  here(
    'yXLM',
    'yXLM',
    'coin',
    '#4a5a8a',
    'GARDNV3Q7YGT4AKSDF25LT32YSCCW4EV22Y2TV3I2PU2MMXJTEDL5T55',
    'ultracapital.xyz',
    1615892870,
  ),
  here(
    'BLND',
    'Blend',
    'coin',
    '#36b04a',
    'GDJEHTBE6ZHUXSWFI642DCGLUOECLHPF3KSXHPXTSTJ7E3JF6MQ5EZYY',
    'blend.capital',
    1714683540,
  ),
  here(
    'XRF',
    'Reflector',
    'coin',
    '#6a6a66',
    'GCHI6I3X62ND5XUMWINNNKXS2HPYZWKFQBZZYBSMHJ4MIP2XJXSZTXRF',
    'reflector.network',
    1722480452,
  ),
  here(
    'SCOP',
    'Scopuly',
    'coin',
    '#546dec',
    'GC6OYQJIZF3HFXCYPFCBXYXNGIBQ4TNSFUBUXQJOZWIP6F3YZK4QH3VQ',
    'scopuly.com',
    1561458466,
  ),
  here(
    'AFR',
    'Afreum',
    'coin',
    '#6a6a66',
    'GBX6YI45VU7WNAAKA3RBFDR3I3UKNFHTJPQ5F6KOOKSGYIAM4TRQN54W',
    'afreum.com',
    1601921461,
  ),
  here(
    'XTAR',
    'Dogstar',
    'meme',
    '#ff223b',
    'GAORYJ3KBDGIM7FFSKVUJHJ5NEFWIRDIAGGBJBJS7TY6ECZS53257IG4',
    'dogstarcoin.com',
    1639937537,
  ),
  here(
    'KALE',
    'KALE',
    'meme',
    '#046915',
    'GBDVX4VELCDSQ54KQJYTNHXAHFLBCA77ZY2USQBM4CSHTTV7DME7KALE',
    'kalepail.com',
    1731272460,
  ),
  here('CETES', 'Mexico’s treasury bills', 'bill', '#a5b41a', ETHERFUSE, 'etherfuse.com', 1734729673),
  here('TESOURO', 'Brazil’s treasury bonds', 'bill', '#8a9a10', ETHERFUSE, 'etherfuse.com', 1744054453),
  here('USTRY', 'US treasury bills', 'bill', '#a5b41a', ETHERFUSE, 'etherfuse.com', 1734729464),
  here(
    'USDY',
    'Ondo dollar yield',
    'bill',
    '#1b3966',
    'GAJMPX5NBOG6TQFPQGRABJEEB2YE7RFRLUKJDZAZGAD5GFX4J7TADAZ6',
    'ondo.finance',
    1756340239,
  ),
  here(
    'EURC',
    'Euro',
    'cash',
    '#2775ca',
    'GDHU6WRG4IEQXM5NZ4BMPKOXHW76MZM4Y2IEMFDVXBSDP6SJY4ITNPP2',
    'circle.com',
    1693492303,
    'EUR',
  ),
  here(
    'EURZ',
    'Euro',
    'cash',
    '#5a1aa6',
    'GAM5BKSKTHYS6IE4OUHCISGI6YVH75XIMOCG4RB5TR74KZDJRSNKEURZ',
    'zeam.money',
    1755522826,
    'EUR',
  ),
  here(
    'GBPZ',
    'British pound',
    'cash',
    '#5a1aa6',
    'GCTG4YT2ZTYRODK5JCXFJ6V7P6HMQ62L27PPG5UGK57VUFDJ7DFDGBPZ',
    'zeam.money',
    1769494302,
    'GBP',
  ),
  here(
    'ZARZ',
    'South African rand',
    'cash',
    '#5a1aa6',
    'GAROH4EV3WVVTRQKEY43GZK3XSRBEYETRVZ7SVG5LHWOAANSMCTJBB3U',
    'zeam.money',
    1711658066,
    'ZAR',
  ),
  here(
    'ARS',
    'Argentine peso',
    'cash',
    '#74acdf',
    'GCYE7C77EB5AWAA25R5XMWNI2EDOKTTFTTPZKM2SR5DI4B4WFD52DARS',
    'anclap.com',
    1580311704,
    'ARS',
  ),
  here(
    'PEN',
    'Peruvian sol',
    'cash',
    '#cd0301',
    'GA4TDPNUCZPTOHB3TKUYMDCRVATXKEADH7ZEYEBWJKQKE2UBFCYNBPEN',
    'anclap.com',
    1620318679,
    'PEN',
  ),
  here(
    'NGNC',
    'Nigerian naira',
    'cash',
    '#126845',
    'GASBV6W7GGED66MXEVC7YZHTWWYMSVYEY35USF2HJZBLABLYIFQGXZY6',
    'ngnc.online',
    1638053879,
    'NGN',
  ),
  book('PEPE', 'Pepe', 'meme', '#4c9541', 'kPEPE', { per: 1000 }),
  book('SHIB', 'Shiba Inu', 'meme', '#ffa409', 'kSHIB', { per: 1000 }),
  book('BONK', 'Bonk', 'meme', '#ffd901', 'kBONK', { per: 1000 }),
  book('WIF', 'dogwifhat', 'meme', '#c9ab87'),
  book('PENGU', 'Pudgy Penguins', 'meme', '#82aafb'),
  book('TRUMP', 'Official Trump', 'meme', '#e7c977'),
  book('GOLD', 'Gold', 'metal', '#d69a00', 'xyz:GOLD'),
  book('SILVER', 'Silver', 'metal', '#6a6a66', 'xyz:SILVER'),
  book('WTI', 'Oil', 'metal', '#6a6a66', 'xyz:CL'),
  book('PLATINUM', 'Platinum', 'metal', '#6a6a66', 'xyz:PLATINUM'),
  book('TSLA', 'Tesla', 'stock', '#e31937', 'xyz:TSLA'),
  book('NVDA', 'Nvidia', 'stock', '#76b900', 'xyz:NVDA'),
  book('AAPL', 'Apple', 'stock', '#6a6a66', 'xyz:AAPL'),
  book('MSFT', 'Microsoft', 'stock', '#f1511b', 'xyz:MSFT'),
  book('GOOGL', 'Google', 'stock', '#3086ff', 'xyz:GOOGL'),
  book('AMZN', 'Amazon', 'stock', '#ff9900', 'xyz:AMZN'),
  book('META', 'Meta', 'stock', '#0181fa', 'xyz:META'),
  book('AMD', 'AMD', 'stock', '#6a6a66', 'xyz:AMD'),
  book('PLTR', 'Palantir', 'stock', '#6a6a66', 'xyz:PLTR'),
  book('COIN', 'Coinbase', 'stock', '#0052ff', 'xyz:COIN'),
  book('NFLX', 'Netflix', 'stock', '#b1060f', 'xyz:NFLX'),
  book('SPCX', 'SpaceX', 'stock', '#6a6a66', 'xyz:SPCX'),
  book('MSTR', 'Strategy', 'stock', '#fa6710', 'xyz:MSTR'),
  book('SMH', 'Chip makers', 'fund', '#24344b', 'xyz:SMH'),
  book('XLE', 'US energy', 'fund', '#00b8d4', 'xyz:XLE'),
  book('TLT', 'US 20-year bonds', 'fund', '#d80027', 'xyz:TLT'),
  book('EWJ', 'Japanese companies', 'fund', '#d80027', 'xyz:EWJ'),
  book('EWZ', 'Brazilian companies', 'fund', '#6da544', 'xyz:EWZ'),
  book('SP500', 'S&P 500', 'index', '#d6002a', 'xyz:SP500'),
  book('NDX', 'Nasdaq 100', 'index', '#0092bc', 'xyz:XYZ100'),
  book('JP225', 'Nikkei 225', 'index', '#bc002d', 'xyz:JP225'),
  book('KR200', 'Kospi 200', 'index', '#ce2a37', 'xyz:KR200'),
  book('JPY', 'Japanese yen', 'cash', '#d80027', 'xyz:JPY', { turned: true }),
  book('OPENAI', 'OpenAI', 'pre', '#6a6a66', 'io:OAI'),
  book('ANDURIL', 'Anduril', 'pre', '#6a6a66', 'io:ANDURIL'),
  book('KRAKEN', 'Kraken', 'pre', '#5741d9', 'io:KRAK'),
  book('KALSHI', 'Kalshi', 'pre', '#01cd8e', 'io:KLSH'),
  book('POLY', 'Polymarket', 'pre', '#1652f0', 'io:POLY'),
]
export const THINGS: readonly Known[] = LIST.map((t) => {
  const ever = EVER[t.code]
  return ever ? { ...t, ever } : t
})

/** Bitcoin has a price everywhere, and this is what people do with the one that's on Stellar. */
export const onStellar = (coin: string) => `here:${coin}`
