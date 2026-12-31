import { DocsPage } from 'fumadocs-ui/layouts/notebook/page'
import Link from 'next/link'
import type { CSSProperties } from 'react'
import { Shot } from '@/components/parts'
import { book } from '@/lib/source'

/** A part of the wallet, its page, its screen, and how far down that screen the picture starts. */
const cards = [
  ['Long or short', 'Up to 10×', '/use/long-or-short', 'long', 14],
  ['Up or Down', 'In five minutes', '/use/up-or-down', 'round', 14],
  ['Social', 'Copy a trade', '/use/social', 'live', 33],
  ['Quantum-safe', 'Same address', '/how/old-key', 'protection', 17],
  ['Coins and prices', 'Every coin on Stellar', '/use/market', 'explore', 46],
  ['Pay and get paid', 'Or send a link', '/use/pay', 'get-paid', 42],
  ['Swap', 'One coin for another', '/use/swap-and-earn#swap', 'swap', 15],
  ['Earn and borrow', 'Let your money work', '/use/swap-and-earn#earn', 'earn', 15],
] as const

/** The docs' first page. Beside it stands the list of all pages; a phone has no room for that, so there it comes under the cards. */
export default function Home() {
  return (
    <DocsPage full breadcrumb={{ enabled: false }} footer={{ enabled: false }}>
      <header className="front-top">
        <div>
          <h1>Stillmine docs</h1>
          <p>How each part of the wallet works.</p>
        </div>
        <Link className="front-start" href="/use/start">
          Make a wallet
        </Link>
      </header>
      <div className="front-cards">
        {cards.map(([name, says, page, shot, from]) => (
          <Link key={page} href={page} style={{ '--from': `${-from}%` } as CSSProperties}>
            <Shot name={shot} alt="" now />
            <b>{name}</b>
            <span>{says}</span>
          </Link>
        ))}
      </div>
      <nav className="front-book" aria-label="All pages">
        {book.map(({ name, pages }) => (
          <section key={name}>
            <h2>{name}</h2>
            {pages.map((page) => (
              <Link key={page.url} href={page.url}>
                {page.data.title}
              </Link>
            ))}
          </section>
        ))}
      </nav>
    </DocsPage>
  )
}
