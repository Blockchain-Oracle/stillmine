/**
 * The logo of somebody else's site: the icon it has at its own web address, as a browser's tab shows it. What a site says
 * its logo is, in the papers of a connection, isn't used: anybody can write any link there.
 */
import { outside } from '../outside.ts'
import { pictures } from '../public.ts'

/** Bytes of a page that are read for it. */
const PAGE = 3_000_000
/** How large one probably is when it doesn't say, by what kind it is. */
const [TOUCH, PLAIN] = [180, 32]
/** A drawing can turn white for a dark page, and it stands on white here. So a large picture goes before it. */
const DRAWN = 100

const inTag = (tag: string, name: string) =>
  new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i')
    .exec(tag)
    ?.slice(1)
    .find((x) => x !== undefined)
    ?.replaceAll('&amp;', '&')

/** The links to a page's icons, the largest first, and the place where one is when it names none. */
export function iconsIn(page: string, host: string): string[] {
  const base = `https://${host}/`
  const found = [...page.matchAll(/<link\s[^>]*>/gi)].flatMap(([tag]) => {
    const [rel, href] = [inTag(tag, 'rel')?.toLowerCase().split(/\s+/) ?? [], inTag(tag, 'href')]
    const touch = rel.some((r) => r.startsWith('apple-touch-icon'))
    if (!href || !(touch || rel.includes('icon')) || !URL.canParse(href, base)) return []
    const at = new URL(href, base).href
    const size = Number(/(\d+)x\d+/i.exec(inTag(tag, 'sizes') ?? '')?.[1])
    const drawn = /\.svg(?:$|[?#])|^data:image\/svg/i.test(at) || inTag(tag, 'type') === 'image/svg+xml'
    return [{ at, size: drawn ? DRAWN : size || (touch ? TOUCH : PLAIN) }]
  })
  const links = found.sort((a, b) => b.size - a.size).map((f) => f.at)
  return [...new Set([...links.slice(0, 4), `${base}favicon.ico`])]
}

export const siteLogo = (host: string) =>
  pictures.get(
    `site ${host}`,
    async () => {
      const page = await outside(`https://${host}/`, PAGE).catch(() => undefined)
      return iconsIn(page?.body.toString('utf8') ?? '', host)
    },
    `site ${host}`,
  )
