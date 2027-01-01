import { HomeLayout } from 'fumadocs-ui/layouts/home'
import Link from 'next/link'
import { shared } from '@/lib/layout'
import { APP } from '@/lib/source'

/** The same page as on our website: a 404 whose zero is our mark. */
export default function NotFound() {
  return (
    <HomeLayout {...shared}>
      <main className="lost">
        <div className="lost-number" aria-hidden="true">
          4
          <i>
            {/* biome-ignore lint/performance/noImgElement: the docs are plain files, with no image service */}
            <img src="/knot.webp" alt="" width={720} height={720} />
          </i>
          4
        </div>
        <h1>There’s nothing at this address</h1>
        <p>Your wallet and your money are where you left them.</p>
        <div className="lost-ways">
          <Link href="/">All pages</Link>
          <a href={APP}>Open wallet</a>
        </div>
      </main>
    </HomeLayout>
  )
}
