/**
 * Links people share. A chat doesn't run our website: it reads the page's first lines for a title and a picture. So the
 * web server sends those readers here, and this small page says it to them. Whoever opens the link never gets it. They
 * get the website as it was built: nothing written by a server stands on the address their passkey belongs to.
 */
import { COIN_LINK, moved, type Thing } from '@stillmine/core/market'
import { showPrice } from '@stillmine/core/prefs'
import { Hono } from 'hono'
import { linkedThing, listedAt, listedLogo } from '../market/read.ts'
import { coinCard, HIGH, plain, WIDE } from './card.ts'
import { draw } from './draw.ts'

/** A picture is of one moment. Its address has that in it, so a chat that kept yesterday's asks for today's. */
const MOMENT = 10 * 60_000
const KEEP = 200

const by = (of: Thing) => {
  const m = moved(of, '1D')
  if (m === undefined || Math.abs(m) < 5e-5) return undefined
  return { up: m > 0, says: `${m > 0 ? '+' : '−'}${Math.abs(m * 100).toFixed(2)}%` }
}
const when = (at: number) =>
  `${new Intl.DateTimeFormat('en-GB', {
    ...{ day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' },
  })
    .format(at)
    .replace(' at ', ', ')} UTC`

const pictures = new Map<string, Promise<Buffer>>()
function pictureOf(of: Thing, at: number) {
  const name = `${of.id} ${Math.floor(at / MOMENT)}`
  const had = pictures.get(name)
  if (had) return had
  const made = draw(
    coinCard({
      ...{ of, price: showPrice(of.usd), change: by(of), when: when(at) },
      logo: listedLogo(of.id),
    }),
  )
  pictures.set(name, made)
  made.catch(() => pictures.delete(name))
  for (const old of pictures.keys()) {
    if (pictures.size <= KEEP) break
    pictures.delete(old)
  }
  return made
}

/** Whoever does see it, with a browser too old for the wallet, has a link to press. */
const page = (title: string, text: string, url: string, picture: string) => `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<title>${plain(title)} · Stillmine</title>
<meta name="viewport" content="width=device-width">
<meta name="description" content="${plain(text)}">
<link rel="canonical" href="${plain(url)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Stillmine">
<meta property="og:url" content="${plain(url)}">
<meta property="og:title" content="${plain(title)}">
<meta property="og:description" content="${plain(text)}">
<meta property="og:image" content="${plain(picture)}">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="${WIDE}">
<meta property="og:image:height" content="${HIGH}">
<meta property="og:image:alt" content="${plain(title)}, with its line of the last day.">
<meta name="twitter:card" content="summary_large_image">
<h1>${plain(title)}</h1>
<p>${plain(text)}</p>
<p><a href="/app">Stillmine</a></p>
</html>
`

/** `site`: the website. `here`: where our server itself is reached, for the picture. */
export function sharedLinks(site: string, here: string) {
  const app = new Hono()
  app.get('/:coin', (c) => {
    const of = linkedThing(c.req.param('coin'))
    const at = listedAt()
    if (!of?.usd || !at) return c.json({ error: 'none' }, 404)
    const link = `${COIN_LINK}${encodeURIComponent(c.req.param('coin'))}`
    const change = by(of)
    // Made ahead: a chat asks for the picture right after the page, and doesn't wait long.
    void pictureOf(of, at).catch(() => undefined)
    c.header('Cache-Control', 'no-cache')
    return c.html(
      page(
        `${of.name} is at ${showPrice(of.usd)}`,
        `${change ? `${change.says} today. ` : ''}Follow it in Stillmine, the quantum-safe wallet for Stellar.`,
        `${site}${link}`,
        `${here}${link}/${Math.floor(at / MOMENT)}.png`,
      ),
    )
  })
  app.get('/:coin/:moment{[0-9]+\\.png}', async (c) => {
    const of = linkedThing(c.req.param('coin'))
    const at = listedAt()
    if (!of?.usd || !at) return c.json({ error: 'none' }, 404)
    const png = await pictureOf(of, at)
    c.header('Cache-Control', 'public, max-age=86400')
    c.header('Cross-Origin-Resource-Policy', 'cross-origin')
    return c.body(png as Uint8Array<ArrayBuffer>, 200, { 'Content-Type': 'image/png' })
  })
  return app
}
