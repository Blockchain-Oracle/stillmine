// node scripts/credits.mjs: writes what the wallet is made with, and each licence in full, to apps/web/public/credits.txt.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const root = new URL('../', import.meta.url).pathname
const seen = new Map()
/** Only what's carried by the browser: these two packages and everything under them. */
function under(name, list) {
  for (const [id, d] of Object.entries(list ?? {})) {
    if (!d.path || id.startsWith('@stillmine/') || id.startsWith('@types/')) continue
    const key = `${id} ${d.version}`
    if (seen.has(key)) continue
    seen.set(key, d.path)
    under(name, d.dependencies)
  }
}
const tree = JSON.parse(
  execFileSync(
    'pnpm',
    ['--filter', '@stillmine/ui', '--filter', '@stillmine/core', 'list', '--prod', '--json', '--depth', '20'],
    {
      cwd: root,
      maxBuffer: 64e6,
    },
  ),
)
for (const p of tree) under(p.name, p.dependencies)

/**
 * The phone app carries more, and lists far more than it carries: most of it only builds the app. So it's built once, and
 * what ended up inside is read off the map that comes with it. Takes about a minute.
 */
const phones = new Set()
const made = mkdtempSync(join(tmpdir(), 'credits-'))
try {
  const [js, map] = [join(made, 'app.js'), join(made, 'app.map')]
  const phone = `${root}apps/mobile`
  const how = ['expo', 'export:embed', '--platform', 'ios', '--dev', 'false', '--minify', 'false']
  execFileSync(
    'npx',
    [...how, '--entry-file', 'src/main.tsx', '--bundle-output', js, '--sourcemap-output', map],
    {
      cwd: phone,
      maxBuffer: 64e6,
    },
  )
  // One map for everything, or one for each file.
  const { sections, sources } = JSON.parse(readFileSync(map, 'utf8'))
  for (const file of sections?.flatMap((s) => s.map.sources) ?? sources) {
    const [, path] = /^(.*\/node_modules\/(?:@[^/]+\/)?[^/@]+)\//.exec(file) ?? []
    if (!path) continue
    const at = existsSync(path) ? path : join(root, path)
    const { name, version } = JSON.parse(readFileSync(`${at}/package.json`, 'utf8'))
    const key = `${name} ${version}`
    if (name.startsWith('@stillmine/') || seen.has(key)) continue
    seen.set(key, at)
    phones.add(key)
  }
} finally {
  rmSync(made, { recursive: true })
}

const parts = [...seen].sort().map(([name, path]) => {
  const about = JSON.parse(readFileSync(`${path}/package.json`, 'utf8'))
  const file = existsSync(path) && readdirSync(path).find((f) => /^(licen[cs]e|copying)/i.test(f))
  const text = file ? readFileSync(`${path}/${file}`, 'utf8').trim() : ''
  return { name, licence: about.license ?? 'See its page', text, phone: phones.has(name) }
})
// What the phone's own system builds in, which no package here names. A file for each, called what it is and its licence.
const native = `${root}scripts/licences`
for (const file of readdirSync(native).sort()) {
  const [, name, licence] = /^(.+) \((.+)\)\.txt$/.exec(file) ?? []
  if (name) parts.push({ name, licence, text: readFileSync(`${native}/${file}`, 'utf8').trim(), phone: true })
}
const lists = readFileSync(`${root}scripts/credits-lists.txt`, 'utf8').trim()
/** The same words are printed once, under every package that uses them. */
function printed(of) {
  const by = new Map()
  for (const p of of) {
    const key = p.text || p.licence
    by.set(key, [...(by.get(key) ?? []), p])
  }
  const each = [...by].map(([text, ps]) =>
    `${ps.map((p) => `${p.name} (${p.licence})`).join('\n')}\n\n${ps[0].text ? text : ''}`.trim(),
  )
  return `${['What Stillmine is made with', lists, ...each].join('\n\n\n')}\n`
}
writeFileSync(`${root}apps/web/public/credits.txt`, printed(parts))
// The extension loads nothing from the network, so it carries its own copy, without what only a phone has inside.
writeFileSync(`${root}apps/extension/public/credits.txt`, printed(parts.filter((p) => !p.phone)))
console.log(
  parts.length,
  'packages;',
  parts
    .filter((p) => !p.text)
    .map((p) => `${p.name} has no licence file (${p.licence})`)
    .join('; '),
)
