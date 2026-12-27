/** Files that aren't code: the sentences in each language, and drawn logos. */
const find = (name) => require(require.resolve(name, { paths: [require.resolve('expo/package.json')] }))
const upstream = find('@expo/metro-config/babel-transformer')
const words = require('@lingui/metro-transformer/expo')

/** The phone draws no styles in a drawing, so each shape gets its own. */
const plain = (svg) => {
  const styles = {}
  for (const [, sheet] of svg.matchAll(/<style>([\s\S]*?)<\/style>/g))
    for (const [, names, does] of sheet.matchAll(/([^{}]+)\{([^}]*)\}/g))
      for (const name of names.split(','))
        styles[name.trim().slice(1)] = [...does.matchAll(/([\w-]+):\s*([^;]+);?/g)].map(
          ([, k, v]) => `${k}="${v.trim()}"`,
        )
  return svg
    .replace(/<style>[\s\S]*?<\/style>|<\?xml[^>]*>|<!--[\s\S]*?-->/g, '')
    .replace(/class="([^"]*)"/g, (_, names) =>
      names
        .split(/\s+/)
        .flatMap((n) => styles[n] ?? [])
        .join(' '),
    )
}

module.exports.transform = (file) =>
  file.filename.endsWith('.po')
    ? words.transform(file)
    : upstream.transform(
        file.filename.endsWith('.svg')
          ? { ...file, src: `export default { xml: ${JSON.stringify(plain(file.src))} }` }
          : file,
      )
