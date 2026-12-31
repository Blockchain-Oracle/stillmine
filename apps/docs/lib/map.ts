import { source } from './source'

/** Where a part sits on the picture: its middle, its size, and how round it is. */
type Spot = { x: number; y: number; w: number; h: number }
type Part = {
  name: string
  page: string
  side: 'left' | 'right'
  ink: string
  /** What the phone shows while somebody points at the name: `public/shots/<shot>.webp`. */
  shot: string
  spot: Spot
  /** Its ring, where it isn't simply round its spot. */
  ring?: string
  /** Where its name stands, where its thread meets the phone, and how it goes on from there. */
  at: number
  edge: number
  thread: string
}

const round = (x: number, y: number, d: number): Spot => ({ x, y, w: d, h: d })
const tab = (x: number): Spot => ({ x, y: 796, w: 68, h: 56 })
/** The button in the middle starts two things, so each has half of it. */
const half = (x: number): Spot => ({ x, y: 796, w: 31, h: 62 })

/** Every part of the wallet's Home and the page that explains it. */
export const parts: Part[] = [
  {
    name: 'Quantum-safe',
    page: '/how/old-key',
    side: 'left',
    ink: 'sky',
    shot: 'protection',
    spot: round(40, 34, 50),
    at: 70,
    edge: 34,
    thread: 'M0 34H15',
  },
  {
    name: 'Get paid',
    page: '/use/pay#get-paid',
    side: 'left',
    ink: 'teal',
    shot: 'get-paid',
    spot: round(150, 443, 64),
    at: 262,
    edge: 384,
    thread: 'M0 384H122Q150 384 150 411',
  },
  {
    name: 'Pay',
    page: '/use/pay',
    side: 'left',
    ink: 'apricot',
    shot: 'pay-who',
    spot: round(58, 443, 64),
    at: 454,
    edge: 443,
    thread: 'M0 443H26',
  },
  {
    name: 'Coins and prices',
    page: '/use/market',
    side: 'left',
    ink: 'indigo',
    shot: 'explore',
    spot: tab(123),
    at: 646,
    edge: 878,
    thread: 'M0 878H95Q123 878 123 850V824',
  },
  {
    name: 'Long or short',
    page: '/use/long-or-short',
    side: 'left',
    ink: 'yellow',
    shot: 'long',
    spot: half(179.5),
    ring: 'M195 765A31 31 0 0 0 195 827',
    at: 838,
    edge: 908,
    thread: 'M0 908H157Q185 908 185 880V826',
  },
  {
    name: 'Other Stellar sites',
    page: '/use/other-sites',
    side: 'right',
    ink: 'slate',
    shot: 'sites',
    spot: round(354, 34, 46),
    at: 70,
    edge: 34,
    thread: 'M390 34H377',
  },
  {
    name: 'Swap',
    page: '/use/swap-and-earn#swap',
    side: 'right',
    ink: 'cobalt',
    shot: 'swap',
    spot: round(241, 443, 64),
    at: 224,
    edge: 384,
    thread: 'M390 384H269Q241 384 241 411',
  },
  {
    name: 'Add money',
    page: '/use/other-networks',
    side: 'right',
    ink: 'yellow',
    shot: 'add-from',
    spot: round(333, 443, 64),
    at: 377,
    edge: 443,
    thread: 'M390 443H365',
  },
  {
    name: 'Social',
    page: '/use/social',
    side: 'right',
    ink: 'apricot',
    shot: 'live',
    spot: tab(337),
    at: 531,
    edge: 796,
    thread: 'M390 796H371',
  },
  {
    name: 'Earn and borrow',
    page: '/use/swap-and-earn#earn',
    side: 'right',
    ink: 'teal',
    shot: 'earn',
    spot: tab(267),
    at: 684,
    edge: 878,
    thread: 'M390 878H295Q267 878 267 850V824',
  },
  {
    name: 'Up or Down',
    page: '/use/up-or-down',
    side: 'right',
    ink: 'plum',
    shot: 'round',
    spot: half(210.5),
    ring: 'M195 765A31 31 0 0 1 195 827',
    at: 838,
    edge: 908,
    thread: 'M390 908H233Q205 908 205 880V826',
  },
]

// A name whose page or heading is gone stops the build here.
for (const { name, page } of parts) {
  const [path = '', heading] = page.split('#')
  const found = source.getPage(path.split('/').filter(Boolean))
  if (!found || (heading && !found.data.toc.some((h) => h.url === `#${heading}`)))
    throw new Error(`The first page's "${name}" leads to ${page}, and that isn't there`)
}
