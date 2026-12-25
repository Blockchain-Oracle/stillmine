/** Every sentence people read, and the languages it's kept in. `pnpm words` collects them from the code. */
import { defineConfig } from '@lingui/conf'
import { formatter } from '@lingui/format-po'

export default defineConfig({
  sourceLocale: 'en',
  locales: ['en', 'es', 'pt', 'fr', 'id', 'ar'],
  catalogs: [
    {
      path: '<rootDir>/packages/ui/src/locales/{locale}',
      include: ['<rootDir>/packages/ui/src', '<rootDir>/packages/core/src'],
      exclude: ['**/*.test.ts', '**/states.tsx', '**/node_modules/**'],
    },
  ],
  format: formatter({ lineNumbers: false }),
  // Core writes its sentences so that plain Node can say them too.
  experimental: { runtimeMacro: true },
})
