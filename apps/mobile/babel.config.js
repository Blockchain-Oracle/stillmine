/**
 * The shared screens are written for the web: their `<div>`s are drawn by `src/draw`, and so are those of the few screens
 * a phone has in place of them. Everything else is an ordinary app.
 */
const { sep } = require('node:path')

/** It comes with Expo and not with us, so it's looked for from there. Xcode and Gradle wouldn't find it otherwise. */
const EXPO = require.resolve('babel-preset-expo', { paths: [require.resolve('expo/package.json')] })

// Asked about no file at all, too: what holds for everything.
const among = (file, ...path) => file.includes(sep + path.join(sep) + sep)
const shared = (file = '') => among(file, 'packages', 'ui') || among(file, 'mobile', 'src', 'instead')
/** Those with sentences in them. */
const ours = (file = '') => shared(file) || among(file, 'packages', 'core') || among(file, 'mobile', 'src')

/** One of our own pages, asked for when it's opened: `src/browser/there.ts` says why it doesn't have to be waited for. */
const pages = ({ template }) => {
  const now = template.expression(`require('@stillmine/mobile/there').there(require(PAGE))`)
  return {
    visitor: {
      CallExpression(path) {
        const [page] = path.node.arguments
        if (path.node.callee.type !== 'Import' || !/^\.{1,2}\/.*\.tsx$/.test(page.value ?? '')) return
        path.replaceWith(now({ PAGE: page }))
      },
    },
  }
}

module.exports = (api) => {
  api.cache(true)
  return {
    overrides: [
      {
        test: shared,
        presets: [[EXPO, { jsxRuntime: 'automatic', jsxImportSource: '@stillmine/mobile/draw' }]],
      },
      { test: (file) => !shared(file), presets: [EXPO] },
      { test: shared, plugins: [pages] },
      { test: ours, plugins: ['@lingui/babel-plugin-lingui-macro'] },
    ],
  }
}
