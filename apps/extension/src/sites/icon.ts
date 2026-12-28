/**
 * A page's own icon, as its tab shows it, drawn again as one small picture. So nothing of the page's comes along that
 * could run, and the wallet asks nobody else for it. Our server never hears which sites this browser is on.
 */

/** As sharp as it's ever shown. */
const SIZE = 128
/** Letters. A picture that small never needs as many. */
export const MOST_LETTERS = 90_000
/** Somebody waits for the wallet to open. Without it by then, it opens without it. */
const PATIENCE = 900
const [TOUCH, PLAIN, DRAWN] = [180, 32, 100]

export const isIcon = (x: unknown): x is string =>
  typeof x === 'string' && x.length <= MOST_LETTERS && /^data:image\/png;base64,[\w+/]+=*$/.test(x)

function links(): string[] {
  const all = [
    ...document.querySelectorAll<HTMLLinkElement>('link[rel~="icon" i], link[rel^="apple-touch-icon" i]'),
  ]
  const sizeOf = (l: HTMLLinkElement) =>
    // A drawing can turn white on a dark screen, and it stands on white in the wallet.
    /svg/i.test(`${l.type} ${l.href}`)
      ? DRAWN
      : Number(/(\d+)x\d+/i.exec(l.getAttribute('sizes') ?? '')?.[1]) ||
        (/apple/i.test(l.rel) ? TOUCH : PLAIN)
  const found = all.sort((a, b) => sizeOf(b) - sizeOf(a)).map((l) => l.href)
  return [...new Set([...found.slice(0, 3), new URL('/favicon.ico', location.origin).href])]
}

async function drawn(link: string): Promise<string | undefined> {
  const from = new Image()
  // One from elsewhere can only be drawn when that place allows it.
  if (new URL(link).origin !== location.origin) from.crossOrigin = 'anonymous'
  from.src = link
  await from.decode()
  const [w, h] = [from.naturalWidth, from.naturalHeight]
  if (!w || !h) return undefined
  const to = document.createElement('canvas')
  to.width = SIZE
  to.height = SIZE
  const by = SIZE / Math.max(w, h)
  to.getContext('2d')?.drawImage(from, (SIZE - w * by) / 2, (SIZE - h * by) / 2, w * by, h * by)
  const is = to.toDataURL('image/png')
  return isIcon(is) ? is : undefined
}

async function find() {
  for (const link of links()) {
    const is = await drawn(link).catch(() => undefined)
    if (is) return is
  }
  return undefined
}

let kept: Promise<string | undefined> | undefined
export function pageIcon(): Promise<string | undefined> {
  kept ??= find().then((is) => {
    // It may only be there later.
    if (!is) kept = undefined
    return is
  })
  return Promise.race([kept, new Promise<undefined>((done) => setTimeout(done, PATIENCE, undefined))])
}
