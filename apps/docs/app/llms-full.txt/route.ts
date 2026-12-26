import { asText, book } from '@/lib/source'

export const revalidate = false

export const GET = async () =>
  new Response((await Promise.all(book.flatMap((part) => part.pages).map(asText))).join('\n\n---\n\n'))
