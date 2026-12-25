// node size.mjs <built folder> <page.html> <limit in kB> [name,name]: everything a page downloads before its first
// screen, compressed as it's sent. It follows the files themselves, so a new shared one can't slip past. The names are
// files fetched on the way to that screen: the page itself, and its words in English.
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { brotliCompressSync } from 'node:zlib'

const [folder, page, limit, names = ''] = process.argv.slice(2)
const all = readdirSync(folder, { recursive: true })
  .map(String)
  .filter((f) => f.endsWith('.js'))
const seen = new Map()
function take(file) {
  if (seen.has(file)) return
  const code = readFileSync(file)
  seen.set(file, brotliCompressSync(code).length)
  for (const [, to] of String(code).matchAll(/(?:from|import)\s*["'`](\.{1,2}\/[^"'`]+\.js)["'`]/g))
    take(resolve(file, '..', to))
}
for (const [, src] of readFileSync(join(folder, page), 'utf8').matchAll(/<script[^>]+src="\/?([^"]+)"/g))
  take(resolve(folder, src))
for (const name of names.split(',').filter(Boolean)) {
  const found = all.filter((f) => new RegExp(`(^|/)${name}-[^/]+\\.js$`).test(f))
  if (!found.length) throw new Error(`No file called ${name} in ${folder}`)
  for (const f of found) take(resolve(folder, f))
}
const kb = [...seen.values()].reduce((a, b) => a + b, 0) / 1000
console.log(`${page}: ${kb.toFixed(1)} kB of ${limit}, in ${seen.size} files`)
if (kb > Number(limit)) {
  for (const [f, n] of [...seen].sort((a, b) => b[1] - a[1])) console.log(`  ${(n / 1000).toFixed(1)} ${f}`)
  process.exit(1)
}
