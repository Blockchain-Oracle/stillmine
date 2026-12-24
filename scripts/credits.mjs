// node scripts/credits.mjs: writes what the wallet is made with, and each licence in full, to apps/web/public/credits.txt.
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'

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

const parts = [...seen].sort().map(([name, path]) => {
  const about = JSON.parse(readFileSync(`${path}/package.json`, 'utf8'))
  const file = existsSync(path) && readdirSync(path).find((f) => /^(licen[cs]e|copying)/i.test(f))
  const text = file ? readFileSync(`${path}/${file}`, 'utf8').trim() : ''
  return { name, licence: about.license ?? 'See its page', text }
})
// The same words are printed once, under every package that uses them.
const by = new Map()
for (const p of parts) {
  const key = p.text || p.licence
  by.set(key, [...(by.get(key) ?? []), p])
}
const lists = readFileSync(`${root}scripts/credits-lists.txt`, 'utf8').trim()
const out = [
  'What Stillmine is made with',
  lists,
  ...[...by].map(([text, ps]) =>
    `${ps.map((p) => `${p.name} (${p.licence})`).join('\n')}\n\n${ps[0].text ? text : ''}`.trim(),
  ),
]
// The extension loads nothing from the network, so it carries its own copy.
for (const app of ['web', 'extension'])
  writeFileSync(`${root}apps/${app}/public/credits.txt`, `${out.join('\n\n\n')}\n`)
console.log(
  parts.length,
  'packages,',
  by.size,
  'licences;',
  parts
    .filter((p) => !p.text)
    .map((p) => `${p.name} has no licence file (${p.licence})`)
    .join('; '),
)
