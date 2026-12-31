import { lingui } from '@lingui/vite-plugin'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react(), lingui({ macroTransform: true })],
  resolve: { dedupe: ['react', 'react-dom', '@tanstack/react-query'] },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    maxWorkers: 1,
    testTimeout: 5_000,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.*', 'src/test/**', 'src/**/*.d.ts', 'src/locales/**'],
      // Screens are mostly tried in the running app. This is where the tests stand, so that they never reach less.
      thresholds: { lines: 17, branches: 11, functions: 13, statements: 16 },
    },
  },
})
