import { defineConfig } from 'vite'

/** Beside the server: the collector, and the one that counts who holds what. */
const OTHERS: Record<string, string> = { market: 'src/market/main.ts', holders: 'src/market/holders.ts' }

/** One file for each program with everything in it, so the server image needs Node and nothing else. */
export default defineConfig(({ mode }) => {
  const other = OTHERS[mode]
  return {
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
