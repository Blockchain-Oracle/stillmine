/** Everywhere they can go, and everything that can be changed on the spot, under the names people use for it. */
import { t } from '@lingui/core/macro'
import { OTHERS, ROUNDS } from '@stillmine/core/config'
import { CURRENCIES, type Currency } from '@stillmine/core/prefs'
import { capital, LANGUAGES, type Language, locale } from '@stillmine/core/say'
import { goesByLink } from '@stillmine/core/send/receiver'
import { hasTrades } from '@stillmine/core/trade/query'
import { useLocation } from 'wouter'
import {
  Bell,
  Bridge,
  Clock,
  Down,
  Eye,
  EyeOff,
  House,
  Plant,
  Plus,
  Scan,
  Swap,
  Up,
} from '../../icons/bold.tsx'
import {
  About,
  Asks,
  Bin,
  Chain,
  Devices,
  File,
  Gear,
  Keys,
  Loan,
  Money,
  Moon,
  Plugs,
  Shield,
  Shut,
  Speech,
  Sun,
  Users,
  World,
} from '../../icons/bold-find.tsx'
import { Trend } from '../../icons/bold-market.tsx'
import { Picture } from '../../icons/bold-more.tsx'
import type { Icon } from '../../icons/few.tsx'
import { pickLanguage } from '../../language.tsx'
import { pageUnder, way } from '../above.ts'
import { useAroundWallet, useCamera, useSaved, useWallet } from '../bindings.tsx'
import { aboutMoney, writeLink } from '../draft.ts'
import { NOTHING } from '../paid/asked.ts'
import { writeSwap } from '../swap/draft.ts'
import { USUAL } from '../swap/sides.ts'
import { Meets } from '../touch/meets.tsx'
import { holdTogether } from '../touch/open.ts'
import { again } from '../tour/seen.ts'

export interface Place {
  id: string
  name: string
  /** What else people call it, with commas between. */
  words?: string
  Icon: Icon
  /** A currency has a logo of its own. */
  flag?: Currency | Language
  /** What it's set to now. */
  now?: string | undefined
  /** It changes right here, and this is how it is now. */
  on?: boolean
  /** One of a long row of the same, so a coin or a person with that name comes first. */
  many?: boolean
  run: () => void
}

export function usePlaces(): Place[] {
  const { wallet, touch } = useAroundWallet()
  const { id, network, place } = useSaved()
  const { prefs, wallet: saved } = useWallet()
  const camera = useCamera()
  const [at, go] = useLocation()
  // It takes the search's own step in the history, so Back goes to the page they were on.
  const to = (path: string, more?: object | string) => () =>
    go(path, {
      replace: true,
      state: typeof more === 'string' ? more : { ...(way().from && { from: pageUnder(at) }), ...more },
    })
  const currency = new Intl.DisplayNames(locale(), { type: 'currency' })
  const called = (c: string) => capital(currency.of(c) ?? c)
  const dark = prefs.theme === 'dark'
  return [
    { id: 'home', name: t`Home`, words: t`balance, start`, Icon: House, run: to('/') },
    {
      ...{ id: 'pay', name: t`Pay`, words: t`send, transfer`, Icon: Up },
      run: () => [aboutMoney(id), to('/send')()],
    },
    {
      ...{
        id: 'paid',
        name: t`Get paid`,
        words: t`receive, my address, my code, QR code, deposit`,
        Icon: Down,
      },
      run: to('/receive'),
    },
    {
      ...{ id: 'ask', name: t`Ask for money`, words: t`request, invoice, payment link`, Icon: Asks },
      run: to('/receive/ask', NOTHING),
    },
    ...(camera
      ? [
          {
            ...{ id: 'scan', name: t`Scan a code`, words: t`camera, QR code`, Icon: Scan },
            run: () => [aboutMoney(id), to('/send', 'scan')()],
          },
        ]
      : []),
    ...(touch?.can()
      ? [
          {
            ...{ id: 'touch', name: t`Hold phones together`, words: t`tap to pay, NFC, contactless` },
            Icon: Meets,
            run: () => [to('/')(), holdTogether(false)],
          },
        ]
      : []),
    ...(hasTrades(network)
      ? [
          {
            ...{
              id: 'perps',
              name: t`Perps`,
              words: t`long, short, leverage, futures, margin`,
              Icon: Trend,
            },
            run: to('/explore/perps'),
          },
        ]
      : []),
    {
      ...{ id: 'link', name: t`Send with a link`, words: t`gift, someone without a wallet`, Icon: Chain },
      run: () => [writeLink(id, (coin) => goesByLink(network, coin)), to('/send/amount')()],
    },
    {
      id: 'swap',
      name: t`Swap`,
      words: t`exchange, trade, convert, buy, sell`,
      Icon: Swap,
      run: () => [writeSwap(id, { giveAt: undefined, intoAt: undefined, onto: undefined }), to('/swap')()],
    },
    {
      id: 'bridge',
      name: t`Bridge`,
      words: [t`another network`, ...Object.values(OTHERS).map((o) => o.name)].join(','),
      Icon: Bridge,
      run: () => [
        writeSwap(id, { giveAt: USUAL, intoAt: undefined, amount: '', of: undefined, onto: undefined }),
        to('/swap', 'bridge')(),
      ],
    },
    { id: 'add', name: t`Add money`, words: t`top up, deposit`, Icon: Plus, run: to('/add') },
    {
      ...{ id: 'out', name: t`Take money out`, words: t`withdraw, cash out, bank`, Icon: Up },
      run: to('/add/out'),
    },
    {
      ...{ id: 'explore', name: t`Explore`, words: t`prices, market, coins, stocks, gold`, Icon: Trend },
      run: to('/explore'),
    },
    { id: 'earn', name: t`Earn`, words: t`lend, interest, yield, savings`, Icon: Plant, run: to('/earn') },
    {
      id: 'borrow',
      name: t`Borrow`,
      words: t`loan, debt, pay back`,
      Icon: Loan,
      run: to('/earn', { half: 'borrow', asks: Date.now() }),
    },
    {
      ...{ id: 'activity', name: t`Activity`, words: t`history, transactions, receipts`, Icon: Clock },
      run: to('/activity'),
    },
    {
      ...{ id: 'people', name: t`People`, words: t`contacts, friends, address book`, Icon: Users },
      run: to('/people'),
    },
    { id: 'save', name: t`Save someone`, words: t`new contact`, Icon: Users, run: to('/people/new') },
    {
      ...{ id: 'coin', name: t`Add a coin`, words: t`token, trustline`, Icon: Money },
      run: to('/protection/coin'),
    },
    {
      ...{ id: 'item', name: t`Add a collectible`, words: t`NFT, picture`, Icon: Picture },
      run: to('/items/find'),
    },
    {
      ...{
        id: 'settings',
        name: t`Settings`,
        words: t`preferences, options, name of this wallet`,
        Icon: Gear,
      },
      run: to('/settings'),
    },
    {
      ...{ id: 'currency', name: t`Currency`, words: t`money, dollars`, Icon: Money, now: prefs.currency },
      run: to('/settings/currency'),
    },
    {
      ...{ id: 'language', name: t`Language`, words: t`translate`, Icon: Speech },
      now: prefs.language === 'device' ? t`Like this device` : LANGUAGES[prefs.language].name,
      run: to('/settings/language'),
    },
    {
      ...{ id: 'lock-after', name: t`Lock after`, words: t`time, automatic`, Icon: Shut },
      run: to('/settings'),
    },
    {
      ...{ id: 'safety', name: t`Safety`, words: t`security, passkey, protection, quantum`, Icon: Shield },
      run: to('/protection'),
    },
    {
      ...{
        id: 'words',
        name: t`Backup words`,
        words: t`private key, secret key, recovery phrase, seed phrase`,
        Icon: Keys,
      },
      now: saved?.words ? undefined : t`Save your words`,
      run: to('/protection/words'),
    },
    {
      ...{ id: 'devices', name: t`Devices`, words: t`phone, computer, passkey`, Icon: Devices },
      run: to('/protection/devices'),
    },
    ...(ROUNDS[network]
      ? [
          {
            ...{
              id: 'rounds',
              name: t`Up or Down`,
              words: t`round, bet, higher or lower, prediction`,
              Icon: Up,
            },
            run: to('/explore/rounds'),
          },
        ]
      : []),
    {
      ...{ id: 'sites', name: t`Other sites`, words: t`connected apps, dapps, WalletConnect`, Icon: Plugs },
      run: to('/sites'),
    },
    {
      ...{ id: 'told', name: t`Messages`, words: t`price alerts, notifications`, Icon: Bell },
      run: to('/settings/messages'),
    },
    {
      ...{ id: 'network', name: t`Network`, words: t`Testnet, Mainnet`, Icon: World, now: place.name },
      // The switch is there.
      run: to('/'),
    },
    {
      ...{ id: 'server', name: t`Your own server`, words: t`Horizon, RPC, node`, Icon: World },
      run: to('/settings/network'),
    },
    {
      ...{ id: 'shown', name: t`Shown on Home`, words: t`hide a coin, hidden, collectibles`, Icon: Eye },
      run: to('/settings/hidden'),
    },
    {
      ...{ id: 'file', name: t`Download my history`, words: t`export, spreadsheet, CSV, tax`, Icon: File },
      run: to('/settings'),
    },
    {
      ...{ id: 'around', name: t`Show me around`, words: t`help, tour, how it works, guide`, Icon: About },
      run: () => [again(), to('/')()],
    },
    {
      id: 'about',
      name: t`About`,
      words: t`help, source code, version`,
      Icon: About,
      run: to('/settings/about'),
    },
    {
      ...{ id: 'remove', name: t`Remove this wallet`, words: t`delete, sign out`, Icon: Bin },
      run: to('/settings/remove'),
    },
    {
      ...{ id: 'lock', name: t`Lock now`, words: t`log out`, Icon: Shut },
      run: () => [to('/')(), void wallet.lock()],
    },
    {
      ...{ id: 'hide', name: prefs.hidden ? t`Show amounts` : t`Hide amounts`, words: t`private, balance` },
      Icon: prefs.hidden ? Eye : EyeOff,
      run: () => void wallet.prefer({ hidden: !prefs.hidden }),
    },
    {
      ...{ id: 'dark', name: t`Dark`, words: t`look, theme, night`, Icon: Moon, on: dark, now: t`Look` },
      run: () => void wallet.prefer({ theme: 'dark' }),
    },
    {
      ...{ id: 'light', name: t`Light`, words: t`look, theme, day`, Icon: Sun, on: prefs.theme === 'light' },
      now: t`Look`,
      run: () => void wallet.prefer({ theme: 'light' }),
    },
    ...CURRENCIES.map((c) => ({
      ...{
        id: c,
        name: `${called(c)} · ${c}`,
        words: `${called(c)}, ${c}`,
        ...{ Icon: Money, flag: c },
        on: c === prefs.currency,
      },
      ...{ now: t`Currency`, many: true },
      run: () => void wallet.prefer({ currency: c }),
    })),
    ...(Object.keys(LANGUAGES) as Language[]).map((l) => ({
      ...{ id: `in-${l}`, name: LANGUAGES[l].name, Icon: Speech, flag: l, on: l === prefs.language },
      ...{ now: t`Language`, many: true },
      run: () => void pickLanguage(l).catch(() => undefined),
    })),
  ]
}
