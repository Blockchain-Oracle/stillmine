import { notFound } from 'next/navigation'
import { asText, mdUrl, source } from '@/lib/source'

export const revalidate = false

const file = (slug: string[]) => `/md/${slug.join('/')}`

/** Each page as plain Markdown, behind "Copy Markdown" and "Open in…". */
export async function GET(_: Request, { params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params
  const page = source.getPages().find((p) => mdUrl(p) === file(slug))
  if (!page) notFound()
  return new Response(await asText(page), { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } })
}

export const generateStaticParams = () =>
  source.getPages().map((p) => ({ slug: mdUrl(p).replace('/md/', '').split('/') }))
