import { docs } from 'collections/server'
import { type InferPageType, loader } from 'fumadocs-core/source'

export const SITE = 'https://docs.stillmine.xyz'
export const APP = 'https://stillmine.xyz/app'
export const REPO = 'https://github.com/Blockchain-Oracle/stillmine'
export const SAYS =
  'Keep your Stellar address, make it quantum-safe. How the old key is switched off, how to pay, swap, bridge and connect dApps with gas on us, and how to leave without us.'

export const source = loader({ baseUrl: '/', source: docs.toFumadocsSource() })
export type Page = InferPageType<typeof source>

/** The three parts and their pages, in the order they're read. */
export const book = source.getPageTree().children.flatMap((part) =>
  part.type === 'folder'
    ? {
        name: String(part.name),
        pages: [part.index, ...part.children].flatMap((n) => {
          const page = n?.type === 'page' ? source.getPage(n.url.split('/').filter(Boolean)) : undefined
          return page ? [page] : []
        }),
      }
    : [],
)

/** The page as a file of plain Markdown. */
export const mdUrl = (page: Page) => `/md/${page.slugs.join('/')}.md`

/** One page as plain Markdown, for people's AI tools. */
export const asText = async (page: Page) =>
  `# ${page.data.title}\n${SITE}${page.url}\n\n${page.data.description}\n\n${await page.data.getText('processed')}`
