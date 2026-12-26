import { HomeLayout } from 'fumadocs-ui/layouts/home'
import Link from 'next/link'
import { shared } from '@/lib/layout'

export default function NotFound() {
  return (
    <HomeLayout {...shared}>
      <main className="flex flex-1 flex-col items-center justify-center gap-4 px-5 py-24 text-center">
        <h1 className="font-semibold text-[40px] tracking-[-0.03em]">There’s no page here</h1>
        <p className="text-fd-muted-foreground">
          It may have moved. Your wallet and your money aren’t affected.
        </p>
        <Link
          href="/"
          className="mt-3 rounded-full bg-fd-primary px-6 py-3 font-semibold text-fd-primary-foreground"
        >
          All pages
        </Link>
      </main>
    </HomeLayout>
  )
}
