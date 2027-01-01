import './global.css'
import { RootProvider } from 'fumadocs-ui/provider/next'
import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { Large } from '@/components/large'
import Search from '@/components/search'
import { Strip } from '@/components/strip'
import { SAYS, SITE } from '@/lib/source'

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: {
    default: 'Stillmine docs: no other Stellar wallet does this',
    template: '%s · Stillmine docs',
  },
  description: SAYS,
  icons: [
    { url: '/favicon.ico', sizes: '48x48' },
    { url: '/mark.png', sizes: '192x192' },
  ],
  openGraph: { siteName: 'Stillmine docs', type: 'website', images: '/card.jpg' },
  twitter: { card: 'summary_large_image', images: '/card.jpg' },
}

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="flex min-h-screen flex-col">
        {/* The wallet's colours follow data-theme, the docs' own parts follow the class. */}
        <RootProvider
          search={{ SearchDialog: Search }}
          theme={{ attribute: ['class', 'data-theme'], defaultTheme: 'light', hotKey: false }}
        >
          <Strip />
          {children}
          <Large />
        </RootProvider>
      </body>
    </html>
  )
}
