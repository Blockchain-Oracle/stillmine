import { DocsPage } from 'fumadocs-ui/layouts/notebook/page'
import Link from 'next/link'
import type { CSSProperties } from 'react'
import { Shot } from '@/components/parts'
import { Phone } from '@/components/phone'

/**
 * A part of the wallet, its page, the screen on its card and how far down that starts, and its screens on the web, in
 * Chrome and on a phone. A press on the card opens all of them (`large.tsx`), its own in the middle.
 */
const cards = [
  ['Long or short', 'Up to 10×', '/use/long-or-short', 'long-web', 0, 'long-pop long-web long-phone'],
  ['Up or Down', 'In five minutes', '/use/up-or-down', 'round', 14, 'round-web round round-pop'],
  ['Social', 'Copy a trade', '/use/social', 'live-web', 0, 'copy-pop live-web live'],
  ['Quantum-safe', 'Same address', '/how/old-key', 'protection', 17, 'grey-web protection grey-pop'],
  ['Coins and prices', 'All of Stellar', '/use/market', 'explore', 46, 'coin-web explore'],
  ['Pay and get paid', 'Or send a link', '/use/pay', 'get-paid', 42, 'pay-web get-paid pay-pop'],
  ['Swap and earn', 'And borrow', '/use/swap-and-earn', 'swap', 15, 'earn-web swap swap-pop'],
  ['In Chrome', 'Beside any site', '/use/extension', 'home-pop', 0, 'person-pop home-pop sites-pop'],
] as const

/** The docs' first page, all of it on one screen: the wallet's real screens on a laptop, and widgets on a phone. */
export default function Home() {
  return (
    <DocsPage full breadcrumb={{ enabled: false }} footer={{ enabled: false }}>
      <header className="front-top">
        <div>
          <h1>Stillmine docs</h1>
          <p>How each part works. On the web, in Chrome, on iPhone and Android.</p>
        </div>
        <Link href="/use/start">Make a wallet</Link>
      </header>
      <div className="front-cards">
        {cards.map(([name, says, page, shot, from, all]) => (
          <Link key={page} href={page} data-large={all} style={{ '--from': `${-from}%` } as CSSProperties}>
            <Shot flat name={shot} alt="" />
            <b>{name}</b>
            <span>{says}</span>
          </Link>
        ))}
      </div>
      <Phone />
    </DocsPage>
  )
}
