import { book, mdUrl, SAYS, SITE } from '@/lib/source'

export const revalidate = false

export const GET = () =>
  new Response(
    `# Stillmine\n\n> ${SAYS}\n\nEverything in one file: ${SITE}/llms-full.txt\n${book
      .map(
        ({ name, pages }) =>
          `\n## ${name}\n\n${pages.map((p) => `- [${p.data.title}](${SITE}${mdUrl(p)}): ${p.data.description}\n`).join('')}`,
      )
      .join('')}`,
  )
