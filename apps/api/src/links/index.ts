/**
 * Links people share. A chat doesn't run our website: it reads the page's first lines for a title and a picture. So the
 * web server sends those readers here, and this small page says it to them. Whoever opens the link never gets it. They
 * get the website as it was built: nothing written by a server stands on the address their passkey belongs to.
 */
import { COIN_LINK, moved, type Thing } from '@stillmine/core/market'
import { showPrice } from '@stillmine/core/prefs'
import { ROUND_LINK, type Round, roundIn, roundName } from '@stillmine/core/rounds/check'
import { type Context, Hono } from 'hono'
import { linkedThing, listedAt, listedLogo } from '../market/read.ts'
import { coinCard, HIGH, plain, WIDE } from './card.ts'
import { draw } from './draw.ts'
import { roundCard, roundIs } from './round.ts'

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
const pictureOf = (of: Thing, at: number) =>
  kept(`${of.id} ${Math.floor(at / MOMENT)}`, () =>
    draw(
      coinCard({
        ...{ of, price: showPrice(of.usd), change: by(of), when: when(at) },
        logo: listedLogo(of.id),
      }),
    ),
  )
/** Drawn once. */
function kept(name: string, make: () => Promise<Buffer>) {
  const had = pictures.get(name)
  if (had) return had
  const made = make()
  pictures.set(name, made)
  made.catch(() => pictures.delete(name))
  for (const old of pictures.keys()) {
    if (pictures.size <= KEEP) break
    pictures.delete(old)
  }
  return made
}

function sent(c: Context, png: Buffer) {
  c.header('Cache-Control', 'public, max-age=86400')
  c.header('Cross-Origin-Resource-Policy', 'cross-origin')
  return c.body(png as Uint8Array<ArrayBuffer>, 200, { 'Content-Type': 'image/png' })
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
<meta property="og:image:alt" content="${plain(title)}, with its line.">
<meta name="twitter:card" content="summary_large_image">
<h1>${plain(title)}</h1>
<p>${plain(text)}</p>
<p><a href="/app">Stillmine</a></p>
</html>
`

/** What one drawing of a round is called. Until it's over it's drawn again every ten minutes. */
const roundMoment = (is: string) =>
  is === 'opens' || is === 'runs' ? `${is}-${Math.floor(Date.now() / MOMENT)}` : is
function roundPicture(r: Round, x: ReturnType<typeof roundIs>) {
  return kept(`${roundName(r)} ${roundMoment(x.is)}`, async () => draw(await roundCard(r, x)))
}
export function sharedRounds(site: string, here: string) {
  const app = new Hono()
  const asked = (c: Context) => {
    const r = roundIn(c.req.param('round') ?? '')
    return r && { r, x: roundIs(r) }
  }
  app.get('/:round', (c) => {
    const it = asked(c)
    if (!it) return c.json({ error: 'none' }, 404)
    const link = `${ROUND_LINK}${roundName(it.r)}`
    void roundPicture(it.r, it.x).catch(() => undefined)
    c.header('Cache-Control', 'no-cache')
    return c.html(
      page(
        it.x.title,
        `${it.x.times}. Up or Down in Stillmine, the quantum-safe wallet for Stellar.`,
        `${site}${link}`,
        `${here}${link}/${roundMoment(it.x.is)}.png`,
      ),
    )
  })
  app.get('/:round/:moment{[a-z]+(?:-[0-9]+)?\\.png}', async (c) => {
    const it = asked(c)
    if (!it) return c.json({ error: 'none' }, 404)
    return sent(c, await roundPicture(it.r, it.x))
  })
  return app
}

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
    return sent(c, await pictureOf(of, at))
  })
  return app
}
