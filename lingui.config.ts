/** Every sentence people read, and the languages it's kept in. `pnpm words` collects them from the code. */
import { defineConfig } from '@lingui/conf'
import { formatter } from '@lingui/format-po'

export default defineConfig({
  sourceLocale: 'en',
  locales: ['en', 'es', 'pt', 'fr', 'id', 'ar'],
  catalogs: [
    {
      path: '<rootDir>/packages/ui/src/locales/{locale}',
      include: ['<rootDir>/packages/ui/src', '<rootDir>/packages/core/src', '<rootDir>/apps/mobile/src'],
      exclude: ['**/*.test.ts', '**/states.tsx', '**/node_modules/**'],
    },
    // Whoever only reads our front page doesn't download the wallet's sentences.
    {
      path: '<rootDir>/apps/web/src/front/locales/{locale}',
      include: ['<rootDir>/apps/web/src/front'],
    },
  ],
  format: formatter({ lineNumbers: false }),
  // Core writes its sentences so that plain Node can say them too.
  experimental: { runtimeMacro: true },
})
