import { lingui } from '@lingui/vite-plugin'
import { API, PASSKEY_HOME, REACHES } from '@stillmine/core/config'
import { REACHES_ACROSS } from '@stillmine/core/config/others'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'wxt'
import { outsidePage, outsideRules } from '../../scripts/outside.ts'

/**
 * The public half of the extension's key. It keeps the extension's ID the same on every machine
 * (nbkeldmmoioljpbelimaohigkcebomcb), so saved wallets and passkeys keep working.
 */
const KEY =
  'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAmRjZP10BhiB6SBaeETFUIZX4i8hxYxVRkePzRPgJ55kaIxEttT2CGC41zAzDxR2tcq3NR3tYP9MZSVFGvL2UzfnyMGpJYSijgqgnP4iFFtmt30ZBH71ComsBobjPloW7Mjrpms2DuTV/GiLL0OGuA5PjzTYQUNZ+roFIsTxjR64Um52me1Qcg67ytt0NrD7ObuIbu1lsBR1KgdHeF0Ixh4RCkFEi9dZj7Z1vMpgxzvMSp3ZCt+FzrzE6mgw8HYy1wExVdGrAGszq7rimOD7u6YggsM7FwPXrOKHSJ0uFRJofYMfV8J48jGO6AyWzekvapHELeKE0KM8cgo48sgzD6QIDAQAB'

const api = process.env.VITE_API ?? API
/** The Chrome store gives an extension its own key. Ours is for everyone who installs it from a file. */
const forStore = !!process.env.STORE

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  ...(forStore && { outDir: '.output/store' }),
  zip: { artifactTemplate: forStore ? 'stillmine-store-{{version}}.zip' : 'stillmine-extension.zip' },
  imports: false,
  vite: () => ({
    plugins: [lingui({ macroTransform: true }), tailwindcss()],
    define: { 'import.meta.env.VITE_API': JSON.stringify(api) },
    resolve: { dedupe: ['react', 'react-dom', '@tanstack/react-query'] },
  }),
  hooks: {
    'build:publicAssets': (_, files) => {
      files.push({ relativeDest: 'outside.html', contents: outsidePage })
    },
  },
  manifest: {
    name: 'Stillmine',
    // The first Chrome that lets an extension use its website's passkey.
    minimum_chrome_version: '122',
    description:
      'No other Stellar wallet does this: perps up to 10×, bets on Bitcoin, trades to copy. On your own address, now quantum-safe.',
    ...(!forStore && { key: KEY }),
    permissions: ['storage', 'sidePanel'],
    // Asked for once somebody wants messages, so installing it says nothing about them.
    optional_permissions: ['notifications'],
    // Lets the extension use the same passkey as the website.
    // Both from the first version: adding one later switches the extension off until each person accepts it.
    host_permissions: [`https://${PASSKEY_HOME}/*`, `${API}/*`],
    content_security_policy: {
      extension_pages: `script-src 'self'; object-src 'none'; connect-src 'self' ${[api, api.replace(/^http/, 'ws'), ...REACHES, ...REACHES_ACROSS].join(' ')}`,
      sandbox: `sandbox allow-scripts; ${outsideRules}`,
    },
    sandbox: { pages: ['outside.html'] },
    action: { default_title: 'Stillmine' },
    icons: { 16: 'icon/16.png', 32: 'icon/32.png', 48: 'icon/48.png', 128: 'icon/128.png' },
  },
})
