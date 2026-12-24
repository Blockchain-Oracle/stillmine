import type { ExpoConfig } from 'expo/config'

/** The website the passkeys belong to. Kept as text: Expo reads this file before our packages are built. */
const HOME = 'stillmine.xyz'
const WEIGHTS = { 400: '400Regular', 500: '500Medium', 600: '600SemiBold' }
const inter = (name: string) => `./node_modules/@expo-google-fonts/inter/${name}/Inter_${name}.ttf`

const config: ExpoConfig = {
  name: 'Stillmine',
  slug: 'stillmine',
  scheme: 'stillmine',
  version: '0.0.1',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  icon: './assets/icon.png',
  ios: {
    bundleIdentifier: 'xyz.stillmine.app',
    associatedDomains: [`webcredentials:${HOME}`],
    supportsTablet: false,
    infoPlist: { ITSAppUsesNonExemptEncryption: false },
  },
  android: {
    package: 'xyz.stillmine.app',
    adaptiveIcon: { foregroundImage: './assets/adaptive.png', backgroundColor: '#30a46c' },
    // A backup must never copy a wallet's saved data to another phone by itself.
    allowBackup: false,
  },
  plugins: [
    [
      'expo-build-properties',
      {
        // Earlier iOS 18 versions could lose or change a passkey's secret between devices.
        ios: { deploymentTarget: '18.4' },
        android: { minSdkVersion: 28 },
      },
    ],
    [
      'expo-font',
      {
        ios: { fonts: Object.values(WEIGHTS).map(inter) },
        // Android doesn't read the family from the files, so it's told which weight is which.
        android: {
          fonts: [
            {
              fontFamily: 'Inter',
              fontDefinitions: Object.entries(WEIGHTS).map(([weight, name]) => ({
                path: inter(name),
                weight: Number(weight),
              })),
            },
          ],
        },
      },
    ],
    [
      'expo-splash-screen',
      {
        image: './assets/splash.png',
        imageWidth: 72,
        backgroundColor: '#ffffff',
        dark: { image: './assets/splash.png', backgroundColor: '#000000' },
      },
    ],
    'expo-sqlite',
    './plugins/signing.js',
  ],
}

export default config
