import { lingui } from '@lingui/vite-plugin'
import { API, REACHES } from '@stillmine/core/config'
import { VIDEO, WEB } from '@stillmine/core/config/links'
import { REACHES_ACROSS } from '@stillmine/core/config/others'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { tape } from '../../proof/tape.ts'
import { messagesProgram } from '../../scripts/messages.ts'
import { movedPage } from '../../scripts/moved.ts'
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
          `frame-src 'self' ${new URL(WEB).origin} ${VIDEO.plays}`,
          "manifest-src 'self'",
          `connect-src 'self' ${[api, api.replace(/^http/, 'ws'), ...REACHES, ...REACHES_ACROSS].join(' ')}`,
          "base-uri 'none'",
          "form-action 'none'",
        ].join('; '),
      },
    },
  ],
})

/**
 * Files that stand on their own: one reaches places nobody listed and holds nothing, one says our messages, and one hands
 * the wallet what a browser kept for it at our old address.
 */
const APART = [
  { fileName: 'outside.html', type: 'text/html', source: outsidePage },
  { fileName: 'messages.js', type: 'text/javascript', source: messagesProgram },
  { fileName: 'moved.html', type: 'text/html', source: movedPage },
]
/** What the wallet's first page is made of, so `moving.ts` can fetch it before it may start. */
const FIRST = /\/(pages\/wallet|wallet\/gate\/index)\.tsx$/
const ahead = (): Plugin => ({
  name: 'stillmine-ahead',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler(_, { bundle = {} }) {
      const files = new Set<string>()
      const add = (file: string) => {
        const chunk = bundle[file]
        if (chunk?.type !== 'chunk' || chunk.isEntry || files.has(file)) return
        files.add(file)
        for (const f of chunk.imports) add(f)
      }
      for (const [file, chunk] of Object.entries(bundle))
        if (chunk.type === 'chunk' && FIRST.test(chunk.facadeModuleId ?? '')) add(file)
      if (!files.size) throw new Error('The wallet’s first page wasn’t found in the build')
      const content = [...files].map((f) => `/${f}`).join(' ')
      return [{ tag: 'meta', attrs: { name: 'stillmine-ahead', content }, injectTo: 'head' }]
    },
  },
})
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
  plugins: [react(), lingui({ macroTransform: true }), tailwindcss(), policy(), apart(), ahead()],
  define: {
    'import.meta.env.VITE_API': JSON.stringify(api),
    // Ten lines of the proof, and not all of it.
    'import.meta.env.VITE_TAPE': JSON.stringify(tape),
  },
  resolve: { dedupe: ['react', 'react-dom', '@tanstack/react-query'] },
  // Six flags and more: files of their own, so whoever never opens the list doesn't fetch them with the page.
  build: { assetsInlineLimit: (file) => (/\/(flags|front\/logos)\//.test(file) ? false : undefined) },
  server: { port: 5180, strictPort: true },
})
