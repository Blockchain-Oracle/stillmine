import { docs } from 'collections/server'
import { type InferPageType, loader } from 'fumadocs-core/source'

export const SITE = 'https://docs.stillmine.xyz'

export const source = loader({ baseUrl: '/', source: docs.toFumadocsSource() })

/** One page as plain Markdown, for people's AI tools. */
export const asText = async (page: InferPageType<typeof source>) =>
  `# ${page.data.title}\n${SITE}${page.url}\n\n${await page.data.getText('processed')}`
