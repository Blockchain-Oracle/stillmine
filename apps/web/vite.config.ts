import { lingui } from '@lingui/vite-plugin'
import { API, REACHES } from '@stillmine/core/config'
import { REACHES_ACROSS } from '@stillmine/core/config/others'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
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

/** Reaches places nobody listed, and holds nothing. */
const apart = (): Plugin => ({
  name: 'stillmine-outside',
  configureServer: (s) => {
    s.middlewares.use('/outside.html', (_, r) => {
      r.setHeader('content-type', 'text/html')
      r.end(outsidePage)
    })
  },
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'outside.html', source: outsidePage })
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
