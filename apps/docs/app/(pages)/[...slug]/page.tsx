import {
  DocsBody,
  DocsDescription,
  DocsPage,
  DocsTitle,
  MarkdownCopyButton,
  ViewOptionsPopover,
} from 'fumadocs-ui/layouts/notebook/page'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { parts } from '@/components/parts'
import { mdUrl, REPO, SITE, source } from '@/lib/source'

interface Props {
  params: Promise<{ slug: string[] }>
}

export default async function Page({ params }: Props) {
  const page = source.getPage((await params).slug)
  if (!page) notFound()
  const Body = page.data.body
  return (
    <DocsPage toc={page.data.toc}>
      <DocsTitle>{page.data.title}</DocsTitle>
      <DocsDescription className="mb-0">{page.data.description}</DocsDescription>
      <div className="flex flex-wrap items-center gap-2 border-fd-border border-b pb-6">
        <MarkdownCopyButton markdownUrl={mdUrl(page)} />
        <ViewOptionsPopover
          markdownUrl={mdUrl(page)}
          pageUrl={`${SITE}${page.url}`}
          githubUrl={`${REPO}/blob/main/apps/docs/content/docs/${page.path}`}
        />
      </div>
      <DocsBody>
        <Body components={parts} />
      </DocsBody>
    </DocsPage>
  )
}

export const generateStaticParams = () => source.generateParams()

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = source.getPage((await params).slug)
  if (!page) return {}
  const { title, description } = page.data
  return {
    title,
    description,
    alternates: { canonical: page.url },
    openGraph: { title, description, url: page.url, images: '/card.jpg' },
  }
}
