import { HomeLayout } from 'fumadocs-ui/layouts/home'
import Link from 'next/link'
import { Drawing } from '@/components/drawings'
import { shared } from '@/lib/layout'
import { book } from '@/lib/source'

/** The whole of the docs on one page: the one idea, drawn, and everything there is to read. */
export default function Home() {
  return (
    <HomeLayout {...shared}>
      <main className="mx-auto w-full max-w-[1080px] px-5 pt-14 pb-24 md:pt-20">
        <h1 className="max-w-[16ch] text-balance font-semibold text-[clamp(38px,6vw,64px)] leading-[1.02] tracking-[-0.036em]">
          Do what your Stellar wallet can’t.
        </h1>
        <p className="mt-5 max-w-[52ch] text-pretty text-[18px] text-fd-muted-foreground leading-[1.55]">
          Trade perps up to 10×, bet on where Bitcoin is in five minutes, and copy a trade you like. These
          pages show how each one works, how your address becomes quantum-safe, and how to check it all
          without trusting us.
        </p>
        <h2 className="mt-14 font-semibold text-[24px] tracking-[-0.02em]">Same address. New key.</h2>
        <Drawing
          of="change"
          alt="Before: your old key can do everything, and your address is public to all. After: your new quantum-safe key approves, your guard checks the approval, and your address is the same as before. Your old key counts for nothing."
        />
        <div className="mt-16 grid gap-x-10 gap-y-14 md:grid-cols-3">
          {book.map(({ name, pages }) => (
            <section key={name}>
              <h2 className="mb-4 font-semibold text-[24px] tracking-[-0.02em]">{name}</h2>
              <ul>
                {pages.map((page) => (
                  <li key={page.url}>
                    <Link
                      href={page.url}
                      className="-mx-3 block rounded-2xl px-3 py-2.5 transition-colors hover:bg-fd-card"
                    >
                      <b className="font-semibold">{page.data.title}</b>
                      <span className="mt-0.5 block text-[14.5px] text-fd-muted-foreground leading-snug">
                        {page.data.description}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </main>
    </HomeLayout>
  )
}
