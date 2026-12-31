import { DocsPage } from 'fumadocs-ui/layouts/notebook/page'
import Link from 'next/link'
import type { CSSProperties } from 'react'
import { Shot } from '@/components/parts'
import { Phone } from '@/components/phone'

/**
 * A part of the wallet, its page, its screen, and how far down that screen the picture starts.
 * The website, the extension and the phone apps are all among them.
 */
const cards = [
  ['Long or short', 'Up to 10×', '/use/long-or-short', 'long-web', 0],
  ['Up or Down', 'In five minutes', '/use/up-or-down', 'round', 14],
  ['Social', 'Copy a trade', '/use/social', 'live-web', 0],
  ['Quantum-safe', 'Same address', '/how/old-key', 'protection', 17],
  ['Coins and prices', 'All of Stellar', '/use/market', 'explore', 46],
  ['Pay and get paid', 'Or send a link', '/use/pay', 'get-paid', 42],
  ['Swap and earn', 'And borrow', '/use/swap-and-earn', 'swap', 15],
  ['In Chrome', 'Beside any site', '/use/extension', 'ext-panel', 0],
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
        {cards.map(([name, says, page, shot, from]) => (
          <Link key={page} href={page} style={{ '--from': `${-from}%` } as CSSProperties}>
            <Shot name={shot} alt="" />
            <b>{name}</b>
            <span>{says}</span>
          </Link>
        ))}
      </div>
      <Phone />
    </DocsPage>
  )
}
