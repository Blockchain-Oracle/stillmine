import { DocsLayout } from 'fumadocs-ui/layouts/notebook'
import Link from 'next/link'
import { Manual } from '@/components/map'
import { shared } from '@/lib/layout'
import { parts } from '@/lib/map'
import { book, source } from '@/lib/source'

/** The docs open with the wallet itself, and every part of it leads to its page. Under it, every page there is. */
export default function Home() {
  return (
    <DocsLayout
      {...shared}
      tree={source.getPageTree()}
      tabMode="navbar"
      tabs={book.map(({ name, pages }) => ({ title: name, url: pages[0]?.url ?? '/' }))}
      nav={{ ...shared.nav, mode: 'top' }}
      containerProps={{ className: 'front-page' }}
    >
      <main className="front">
        <div className="front-top" data-theme="dark">
          <div>
            <h1>Stillmine docs</h1>
            <p>Press a part of the wallet to see how it works.</p>
            <Link className="front-start" href="/use/start">
              Make a wallet
            </Link>
          </div>
          <Manual parts={parts} />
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
      </main>
    </DocsLayout>
  )
}
