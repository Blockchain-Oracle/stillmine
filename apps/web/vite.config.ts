import { createHash } from 'node:crypto'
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
          "img-src 'self' data:",
          "manifest-src 'self'",
          `connect-src 'self' ${[api, api.replace(/^http/, 'ws'), ...REACHES].join(' ')}`,
          "base-uri 'none'",
          "form-action 'none'",
        ].join('; '),
      },
    },
  ],
})

export default defineConfig({
  plugins: [react(), tailwindcss(), policy()],
  define: { 'import.meta.env.VITE_API': JSON.stringify(api) },
  resolve: { dedupe: ['react', 'react-dom', '@tanstack/react-query'] },
  server: { port: 5180, strictPort: true },
})
