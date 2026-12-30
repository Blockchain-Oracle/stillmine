/**
 * The app opened by a link: a payment somebody asks for, money they were sent, a new device that wants in, or a site that
 * wants to connect. The same links the website reads, with the same rules.
 */
import { readLink } from '@stillmine/core/people/links'
import { siteCode } from '@stillmine/core/sites/code'
import { openAsk, openLink } from '@stillmine/ui/wallet'
import { Linking } from 'react-native'
import { goNext } from '../../../packages/ui/src/wallet/messages/next.tsx'

function open(url?: string | null) {
  if (!url || openLink(url)) return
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
