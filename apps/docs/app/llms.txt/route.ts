import { SITE, source } from '@/lib/source'

export const revalidate = false

export const GET = () =>
  new Response(
    ['# Stillmine', '', 'Keep your Stellar address. Make it quantum-safe.', '']
      .concat(
        source.getPages().map((p) => `- [${p.data.title}](${SITE}${p.url}): ${p.data.description ?? ''}`),
      )
      .join('\n'),
  )
