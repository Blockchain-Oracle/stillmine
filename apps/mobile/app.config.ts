import type { ExpoConfig } from 'expo/config'

/** The website the passkeys belong to. Kept as text: Expo reads this file before our packages are built. */
const HOME = 'stillmine.xyz'
/** The file Google gives an app that wants to hear from it. Without one, Android phones aren't offered messages. */
const GOOGLE = process.env.GOOGLE_SERVICES
/** Said for the scanner and for picking a picture. Telling the picker "no camera" takes it from the whole app on Android. */
const CAMERA = 'To scan a code: an address, a payment, or a site that wants to connect.'
const WEIGHTS = { 500: '500Medium', 600: '600SemiBold' }
const font = (name: string) => `./node_modules/@expo-google-fonts/geist/${name}/Geist_${name}.ttf`

const config: ExpoConfig = {
  name: 'Stillmine',
  slug: 'stillmine',
  // The second is Stellar's own, for any payment link.
  scheme: ['stillmine', 'web+stellar'],
  version: '0.0.1',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  icon: './assets/icon.png',
  ios: {
    bundleIdentifier: 'xyz.stillmine.app',
    associatedDomains: [`webcredentials:${HOME}`, `applinks:${HOME}`],
    supportsTablet: false,
    // Reading an Android phone that shows itself as a tag. Between iPhones it's the distance chip.
    entitlements: { 'com.apple.developer.nfc.readersession.formats': ['TAG'] },
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
      // What our own app answers to on an Android phone. An iPhone only asks for what's named here.
      'com.apple.developer.nfc.readersession.iso7816.select-identifiers': ['F05354494C4C4D494E4501'],
      NFCReaderUsageDescription: 'To pay somebody by holding your phone to theirs.',
      NSNearbyInteractionUsageDescription: 'To know that two phones are held together, and which one.',
      NSLocalNetworkUsageDescription: 'To find the phone you hold yours to, to pay or get paid.',
      NSBonjourServices: ['_stillmine-tap._tcp'],
    },
  },
  android: {
    package: 'xyz.stillmine.app',
    // A site's code. Android asks which wallet to open it with, an iPhone wouldn't: there a site names ours.
    scheme: 'wc',
    intentFilters: [
      {
        ...{ action: 'VIEW', autoVerify: true, category: ['BROWSABLE', 'DEFAULT'] },
        // What somebody was sent, and a coin, a round or a person somebody shared.
        data: [
          { scheme: 'https', host: HOME, path: '/app' },
          { scheme: 'https', host: HOME, pathPrefix: '/c/' },
          { scheme: 'https', host: HOME, pathPrefix: '/r/' },
          { scheme: 'https', host: HOME, pathPrefix: '/p/' },
        ],
      },
    ],
    ...(GOOGLE && { googleServicesFile: GOOGLE }),
    adaptiveIcon: { foregroundImage: './assets/adaptive.png', backgroundColor: '#ffd81f' },
    // A backup must never copy a wallet's saved data to another phone by itself. On an iPhone `modules/quiet` sees to it.
    allowBackup: false,
    // Libraries ask for these and nothing here uses them. A wallet that wants to draw over other apps looks like a thief.
    blockedPermissions: [
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.READ_MEDIA_IMAGES',
    ],
  },
  plugins: [
    [
      'expo-build-properties',
      {
        // Earlier iOS 18 versions could lose or change a passkey's secret between devices.
        ios: { deploymentTarget: '18.4' },
        // Packed smaller, so the app downloads faster.
        android: { minSdkVersion: 28, useLegacyPackaging: true },
      },
    ],
    [
      'expo-font',
      {
        ios: { fonts: Object.values(WEIGHTS).map(font) },
        // Android doesn't read the family from the files, so it's told which weight is which.
        android: {
          fonts: [
            {
              fontFamily: 'Geist',
              fontDefinitions: Object.entries(WEIGHTS).map(([weight, name]) => ({
                path: font(name),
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
        // Our mark on our yellow, as `src/opening.tsx` has it. That goes on from here.
        image: './assets/splash.png',
        imageWidth: 120,
        backgroundColor: '#ffd81f',
        dark: { image: './assets/splash.png', backgroundColor: '#f2cb12' },
      },
    ],
    'expo-notifications',
    'expo-sqlite',
    'expo-localization',
    [
      'expo-camera',
      {
        cameraPermission: CAMERA,
        microphonePermission: false,
        recordAudioAndroid: false,
      },
    ],
    // The phone's own picker gives us the one picture they chose, so it never has to ask for all of them.
    ['expo-image-picker', { photosPermission: false, cameraPermission: CAMERA, microphonePermission: false }],
    './plugins/signing.js',
    './plugins/glance.js',
  ],
}

export default config
