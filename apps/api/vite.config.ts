import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import { BESIDE } from './src/links/beside.ts'

/** Beside the server: the collector, the one that counts who holds what, and the one that draws a shared link's picture. */
const OTHERS: Record<string, string> = {
  ...{ market: 'src/market/main.ts', holders: 'src/market/holders.ts' },
  drawing: 'src/links/drawing.ts',
}
/** What that one needs beside itself. */
const beside = (): Plugin => ({
  name: 'stillmine-beside',
  generateBundle() {
    for (const [fileName, from] of Object.entries(BESIDE))
      this.emitFile({ type: 'asset', fileName, source: readFileSync(from) })
  },
})

/** One file for each program with everything in it, so the server image needs Node and nothing else. */
export default defineConfig(({ mode }) => {
  const other = OTHERS[mode]
  return {
    plugins: mode === 'drawing' ? [beside()] : [],
    build: {
      ssr: other ?? 'src/index.ts',
      target: 'node24',
      minify: false,
      emptyOutDir: !other,
      rolldownOptions: {
        output: { codeSplitting: false, entryFileNames: other ? `${mode}.js` : 'index.js' },
      },
    },
    ssr: { noExternal: true },
  }
})
