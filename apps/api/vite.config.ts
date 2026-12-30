import { defineConfig } from 'vite'

/** One file for each program with everything in it, so the server image needs Node and nothing else. */
export default defineConfig(({ mode }) => {
  const market = mode === 'market'
  return {
    build: {
      ssr: market ? 'src/market/main.ts' : 'src/index.ts',
      target: 'node24',
      minify: false,
      emptyOutDir: !market,
      rolldownOptions: {
        output: { codeSplitting: false, entryFileNames: market ? 'market.js' : 'index.js' },
      },
    },
    ssr: { noExternal: true },
  }
})
