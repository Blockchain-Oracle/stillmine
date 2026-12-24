const { existsSync } = require('node:fs')
const { homedir } = require('node:os')
const { join } = require('node:path')
const { withAppBuildGradle } = require('expo/config-plugins')

/**
 * Signs every Android build, debug and release, with our own key.
 * Expo's default key is public. Anyone could sign an app with it, and if our website trusted it, that app could ask for
 * the passkeys our wallets are made from. Without our key on this machine, builds still work but can't use passkeys.
 */
module.exports = (config) =>
  withAppBuildGradle(config, (c) => {
    const keys = process.env.STILLMINE_KEYS ?? join(homedir(), '.stillmine/secrets')
    const file = join(keys, 'android.keystore')
    if (!existsSync(file) || !existsSync(join(keys, 'android.password'))) return c
    // Gradle reads the password itself, so it is never written into the project.
    const secret = `new File('${join(keys, 'android.password')}').text.trim()`
    const block = /signingConfigs \{\s*debug \{[\s\S]*?\n {8}\}\n/
    if (!block.test(c.modResults.contents)) throw new Error('signing: Expo changed its Android template')
    c.modResults.contents = c.modResults.contents.replace(
      block,
      `signingConfigs {
        debug {
            storeFile file('${file}')
            storePassword ${secret}
            keyAlias 'stillmine'
            keyPassword ${secret}
        }
`,
    )
    return c
  })
