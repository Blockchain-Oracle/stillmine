import { DocsLayout } from 'fumadocs-ui/layouts/notebook'
import type { ReactNode } from 'react'
import { shared } from '@/lib/layout'
import { source } from '@/lib/source'

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <DocsLayout {...shared} tree={source.getPageTree()} tabMode="navbar" nav={{ ...shared.nav, mode: 'top' }}>
      {children}
    </DocsLayout>
  )
}
