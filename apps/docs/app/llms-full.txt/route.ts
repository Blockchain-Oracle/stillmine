import { asText, source } from '@/lib/source'

export const revalidate = false

export const GET = async () =>
  new Response((await Promise.all(source.getPages().map(asText))).join('\n\n---\n\n'))
