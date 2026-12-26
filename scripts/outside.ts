/**
 * A page apart, for places nobody listed: the site behind `ada*example.com`, or a server someone typed in. The wallet's
 * own page can't reach those. This one can, and holds nothing: no storage, no keys, no way to the wallet but answers.
 * The website and the extension each carry it as `outside.html`.
 */
import { createHash } from 'node:crypto'

const LARGEST = 8_000_000
/** Runs in that page, so it can't use anything from here. */
function outside(largest: number) {
  addEventListener('message', async (e: MessageEvent) => {
    const [port] = e.ports
    if (e.source !== parent || !port) return
    const { url, method, body } = e.data as { url: string; method?: string; body?: string }
    try {
      const r = await fetch(url, {
        ...{ method: method ?? 'GET', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' },
        ...(body !== undefined && { body, headers: { 'content-type': 'application/json' } }),
        signal: AbortSignal.timeout(15_000),
      })
      const text = await r.text()
      if (text.length > largest) throw new Error('Too long')
      port.postMessage({ status: r.status, text, block: r.headers.get('latest-ledger') })
    } catch (why) {
      port.postMessage({ why: String(why) })
    }
  })
  parent.postMessage('outside-ready', '*')
}

const script = `(${outside.toString()})(${LARGEST})`
const hash = createHash('sha256').update(script).digest('base64')
export const outsideRules = `default-src 'none'; script-src 'sha256-${hash}'; connect-src https: http://localhost:* http://127.0.0.1:*`
export const outsidePage = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${outsideRules}"><script>${script}</script>`
