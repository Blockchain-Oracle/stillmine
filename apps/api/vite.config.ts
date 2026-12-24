import { defineConfig } from 'vite'

/** One file with everything in it, so the server image needs Node and nothing else. */
export default defineConfig({
  build: {
    ssr: 'src/index.ts',
    target: 'node24',
    minify: false,
    rolldownOptions: { output: { codeSplitting: false } },
  },
  ssr: { noExternal: true },
})
