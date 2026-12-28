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
      exclude: ['**/*.test.ts', '**/states.tsx', '**/node_modules/**', '**/wallet/gate/**'],
    },
    // Whoever has a wallet doesn't download what's said before there is one.
    {
      path: '<rootDir>/packages/ui/src/wallet/gate/locales/first-{locale}',
      include: ['<rootDir>/packages/ui/src/wallet/gate'],
    },
    // Nor does anybody on the website download what only the phone's app says.
    {
      path: '<rootDir>/apps/mobile/src/locales/{locale}',
      include: ['<rootDir>/apps/mobile/src'],
      exclude: ['**/node_modules/**', '**/walk.tsx'],
    },
    // Whoever only reads our front page doesn't download the wallet's sentences.
    {
      path: '<rootDir>/apps/web/src/front/locales/words-{locale}',
      include: ['<rootDir>/apps/web/src/front'],
      exclude: ['**/front/rest/**'],
    },
    // And its first screen doesn't wait for what's said further down.
    {
      path: '<rootDir>/apps/web/src/front/rest/locales/more-{locale}',
      include: ['<rootDir>/apps/web/src/front/rest'],
    },
  ],
  format: formatter({ lineNumbers: false }),
  // Core writes its sentences so that plain Node can say them too.
  experimental: { runtimeMacro: true },
})
