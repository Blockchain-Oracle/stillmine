import './global.css'
import { DocsLayout } from 'fumadocs-ui/layouts/docs'
import { RootProvider } from 'fumadocs-ui/provider/next'
import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import type { ReactNode } from 'react'
import Search from '@/components/search'
import { SITE, source } from '@/lib/source'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: 'Stillmine docs', template: '%s · Stillmine docs' },
  description: 'Keep your Stellar address. Make it quantum-safe.',
  icons: '/mark.svg',
}

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={inter.className} suppressHydrationWarning>
      <body className="flex min-h-screen flex-col">
        <RootProvider search={{ SearchDialog: Search }}>
          <DocsLayout
            tree={source.getPageTree()}
            githubUrl="https://github.com/Blockchain-Oracle/stillmine"
            nav={{
              title: (
                <>
                  {/* biome-ignore lint/performance/noImgElement: a 600-byte drawing needs no image service */}
                  <img src="/mark.svg" alt="" width={24} height={24} />
                  Stillmine
                </>
              ),
            }}
          >
            {children}
          </DocsLayout>
        </RootProvider>
      </body>
    </html>
  )
}
