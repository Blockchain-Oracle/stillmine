const { execFileSync } = require('node:child_process')
const { existsSync } = require('node:fs')
const { dirname, join, relative, resolve } = require('node:path')
const { getDefaultConfig } = require('expo/metro-config')

// The look first, so what's drawn is never older than the website's.
execFileSync(process.execPath, [join(__dirname, 'look/read.mjs')], { stdio: 'inherit' })

const config = getDefaultConfig(__dirname)
const { assetExts, sourceExts } = config.resolver

/** What the shared code expects of a browser, and what a phone has in its place. */
const INSTEAD = {
  wouter: join(__dirname, 'src/browser/wouter.tsx'),
  'idb-keyval': join(__dirname, 'src/browser/keyval.ts'),
  'react-dom': join(__dirname, 'src/browser/react-dom.tsx'),
  '@stillmine/mobile/there': join(__dirname, 'src/browser/there.ts'),
  '@stillmine/mobile/draw/jsx-runtime': join(__dirname, 'src/draw/jsx-runtime.ts'),
  '@stillmine/mobile/draw/jsx-dev-runtime': join(__dirname, 'src/draw/jsx-dev-runtime.ts'),
}

/**
 * Keys that stand in for passkeys, while the app is being made. `TRIAL=1` puts them in a release build too, to judge
 * speed and movements on a simulator. It's decided here and not in the app, so any other build never reads that file.
 */
const STAND_IN = join(__dirname, 'src/stand-in.ts')
const TRIAL = process.env.TRIAL === '1'

/** Another way to start, for whoever works on the app and has one on this computer. Never in a build anyone else gets. */
const OWN_START = join(__dirname, 'src/start.own.tsx')

const SHARED = join(__dirname, '../../packages/ui/src')
const OWN = join(__dirname, 'src/instead')

module.exports = {
  ...config,
  serializer: {
    ...config.serializer,
    getPolyfills: (on) => [...config.serializer.getPolyfills(on), join(__dirname, 'look/fast.js')],
  },
  transformer: {
    ...config.transformer,
    babelTransformerPath: join(__dirname, 'look/transform.js'),
    // Code is run when it's first used, and not all of it before the first page.
    getTransformOptions: async () => ({
      transform: { experimentalImportSupport: true, inlineRequires: true },
    }),
  },
  resolver: {
    ...config.resolver,
    assetExts: assetExts.filter((e) => e !== 'svg'),
    sourceExts: [...sourceExts, 'svg', 'po'],
    resolveRequest(context, name, platform) {
      const from = context.originModulePath
      const instead = INSTEAD[name]
      if ((context.dev || TRIAL) && name === './passkeys.ts' && from !== STAND_IN)
        return { type: 'sourceFile', filePath: STAND_IN }
      if (context.dev && name === './start.tsx' && existsSync(OWN_START))
        return { type: 'sourceFile', filePath: OWN_START }
      if (instead && from !== instead) return { type: 'sourceFile', filePath: instead }
      // Our files name each other in full. What the phone does differently has the same place and name in `instead`.
      if (name.startsWith('.') && /\.tsx?$/.test(name) && from.startsWith(SHARED)) {
        const own = join(OWN, relative(SHARED, resolve(dirname(from), name)))
        if (existsSync(own)) return { type: 'sourceFile', filePath: own }
      }
      return context.resolveRequest(context, name, platform)
    },
  },
}
