import { createHash } from 'node:crypto'
import { lingui } from '@lingui/vite-plugin'
import { API, REACHES } from '@stillmine/core/config'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { buildStyles } from 'number-flow/csp'
import { defineConfig, type Plugin } from 'vite'

const api = process.env.VITE_API ?? API

/** The rolling digits carry their own styles. Allowed by their exact content, so nothing else gets in. */
const digits = buildStyles().map((css) => `'sha256-${createHash('sha256').update(css).digest('base64')}'`)

/** The page may only run our own code and talk to the services in core's config. */
const policy = (): Plugin => ({
  name: 'stillmine-policy',
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      injectTo: 'head-prepend',
      attrs: {
        'http-equiv': 'Content-Security-Policy',
        content: [
          "default-src 'none'",
          "script-src 'self'",
          `style-src 'self' ${digits.join(' ')}`,
          "font-src 'self'",
          `img-src 'self' data: blob: ${api}`,
          "frame-src 'self'",
          "manifest-src 'self'",
          `connect-src 'self' ${[api, api.replace(/^http/, 'ws'), ...REACHES].join(' ')}`,
          "base-uri 'none'",
          "form-action 'none'",
        ].join('; '),
      },
    },
  ],
})

/**
 * A page apart, for places nobody listed: the site behind `ada*example.com`, or a server someone typed in. The wallet's
 * own page can't reach those. This one can, and holds nothing: no storage, no keys, no way to the wallet but answers.
 */
const outsidePage = () => {
  const script = `(${outside.toString()})(${LARGEST})`
  const hash = createHash('sha256').update(script).digest('base64')
  const rules = `default-src 'none'; script-src 'sha256-${hash}'; connect-src https: http://localhost:* http://127.0.0.1:*`
  return `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${rules}"><script>${script}</script>`
}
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
const apart = (): Plugin => ({
  name: 'stillmine-outside',
  configureServer: (s) => {
    s.middlewares.use('/outside.html', (_, r) => {
      r.setHeader('content-type', 'text/html')
      r.end(outsidePage())
    })
  },
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'outside.html', source: outsidePage() })
  },
})

export default defineConfig({
  plugins: [react(), lingui({ macroTransform: true }), tailwindcss(), policy(), apart()],
  define: { 'import.meta.env.VITE_API': JSON.stringify(api) },
  resolve: { dedupe: ['react', 'react-dom', '@tanstack/react-query'] },
  server: { port: 5180, strictPort: true },
})
