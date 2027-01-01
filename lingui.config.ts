/** Every sentence people read, and the languages it's kept in. `pnpm words` collects them from the code. */
import { defineConfig } from '@lingui/conf'
import { formatter } from '@lingui/format-po'
import { firstFiles, gateFiles, laterFiles } from './scripts/sentences.mjs'

export default defineConfig({
  sourceLocale: 'en',
  locales: ['en', 'es', 'pt', 'fr', 'id', 'ar'],
  catalogs: [
    // What Home says, and what may have to be said on any page.
    { path: '<rootDir>/packages/ui/src/locales/{locale}', include: firstFiles },
    // Every page that isn't there with Home. They come a moment after it. In a folder of their
    // own: beside the others, `later-ar` would be read as a language, and its sentences served in English.
    // And with a name of their own, so `pnpm size` can tell them from the ones Home waits for.
    { path: '<rootDir>/packages/ui/src/locales/later/later-{locale}', include: laterFiles },
    // Whoever has a wallet doesn't download what's said before there is one.
    { path: '<rootDir>/packages/ui/src/wallet/gate/locales/first-{locale}', include: gateFiles },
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
      exclude: ['**/front/rest/**', '**/front/hack/**'],
    },
    // The bounty's page has its own, and nobody else downloads them.
    {
      path: '<rootDir>/apps/web/src/front/hack/locales/bounty-{locale}',
      include: ['<rootDir>/apps/web/src/front/hack'],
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
