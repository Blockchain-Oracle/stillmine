import { lingui } from '@lingui/vite-plugin'
import { API, REACHES } from '@stillmine/core/config'
import { REACHES_ACROSS } from '@stillmine/core/config/others'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { messagesProgram } from '../../scripts/messages.ts'
import { outsidePage } from '../../scripts/outside.ts'

const api = process.env.VITE_API ?? API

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
          "style-src 'self'",
          "font-src 'self'",
          `img-src 'self' data: blob: ${api}`,
          "frame-src 'self'",
          "manifest-src 'self'",
          `connect-src 'self' ${[api, api.replace(/^http/, 'ws'), ...REACHES, ...REACHES_ACROSS].join(' ')}`,
          "base-uri 'none'",
          "form-action 'none'",
        ].join('; '),
      },
    },
  ],
})

/** Two files that stand on their own: one reaches places nobody listed and holds nothing, the other says our messages. */
const APART = [
  { fileName: 'outside.html', type: 'text/html', source: outsidePage },
  { fileName: 'messages.js', type: 'text/javascript', source: messagesProgram },
]
const apart = (): Plugin => ({
  name: 'stillmine-apart',
  configureServer: (s) => {
    for (const { fileName, type, source } of APART)
      s.middlewares.use(`/${fileName}`, (_, r) => {
        r.setHeader('content-type', type)
        r.end(source)
      })
  },
  generateBundle() {
    for (const { fileName, source } of APART) this.emitFile({ type: 'asset', fileName, source })
  },
})

export default defineConfig({
  plugins: [react(), lingui({ macroTransform: true }), tailwindcss(), policy(), apart()],
  define: { 'import.meta.env.VITE_API': JSON.stringify(api) },
  resolve: { dedupe: ['react', 'react-dom', '@tanstack/react-query'] },
  // Six flags and more: files of their own, so whoever never opens the list doesn't fetch them with the page.
  build: { assetsInlineLimit: (file) => (/\/(flags|front\/logos)\//.test(file) ? false : undefined) },
  server: { port: 5180, strictPort: true },
})
