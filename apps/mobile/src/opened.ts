/**
 * The app opened by a link: a payment somebody asks for, money they were sent, a new device that wants in, or a site that
 * wants to connect, or a coin or a round somebody shared. The same links the website reads, with the same rules.
 */
import { WEB } from '@stillmine/core/config/links'
import { COIN_LINK } from '@stillmine/core/market'
import { readLink } from '@stillmine/core/people/links'
import { ROUND_LINK, roundIn } from '@stillmine/core/rounds/check'
import { siteCode } from '@stillmine/core/sites/code'
import { openAsk, openLink } from '@stillmine/ui/wallet'
import { Linking } from 'react-native'
import { goNext } from '../../../packages/ui/src/wallet/messages/next.tsx'
import { roundAt } from '../../../packages/ui/src/wallet/rounds/at.ts'

const COIN = new RegExp(
  `^(?:${new URL(WEB).origin}${COIN_LINK}|stillmine://coin/)((?:[\\w:-]|%[0-9A-Fa-f]{2})+)`,
)
const ROUND = new RegExp(`^${new URL(WEB).origin}${ROUND_LINK}([\\w-]+)`)

function open(url?: string | null) {
  if (!url || openLink(url)) return
  // Our widget leads there too.
  const coin = COIN.exec(url)?.[1]
  if (coin) return goNext({ to: `/coin/${coin}` })
  const round = roundIn(ROUND.exec(url)?.[1] ?? '')
  if (round) return goNext({ to: roundAt(round) })
  const code = siteCode(url)
  if (code) return goNext({ to: '/sites/connect', state: { code } })
  // A site that's connected already only brings the app to the front. What it asks for is on its way.
  if (/^stillmine:\/\/wc\b/.test(url)) return goNext({})
  const link = readLink(url)
  if (link) openAsk(link)
}

let listens = false
/** Once, when the wallet is there to answer. */
export function openedByLinks() {
  if (listens) return
  listens = true
  void Linking.getInitialURL().then(open)
  Linking.addEventListener('url', ({ url }) => open(url))
}
