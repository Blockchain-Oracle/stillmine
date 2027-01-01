/**
 * Which file of the wallet says which sentences: those Home needs at once, or those of the pages a moment later. Read
 * from the imports themselves, so nobody keeps a list. `node scripts/sentences.mjs` says if a page could open without
 * its words: a built app would show a code in their place.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const UI = join(ROOT, 'packages/ui')
const CORE = join(ROOT, 'packages/core')
const exportsOf = (dir) => JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).exports
const OURS = { '@stillmine/ui': [UI, exportsOf(UI)], '@stillmine/core': [CORE, exportsOf(CORE)] }

/** The file an import means, when it's one of ours with code in it. */
function fileOf(name, from) {
  if (name.startsWith('.')) return /\.tsx?$/.test(name) ? resolve(dirname(from), name) : undefined
  const own = Object.keys(OURS).find((o) => name === o || name.startsWith(`${o}/`))
  if (!own) return
  const [dir, names] = OURS[own]
  const to = names[`.${name.slice(own.length)}`]
  return typeof to === 'string' && /\.tsx?$/.test(to) ? join(dir, to) : undefined
}

const STATIC = /^\s*(?:import|export)\s+(?!type\b)(?:([^'";]*?)\s+from\s+)?['"]([^'"]+)['"]/gm
const LAZY = /(typeof\s+)?import\(\s*['"]([^'"]+)['"]\s*\)/g
const onlyTypes = (names) =>
  /^\{[^}]*\}$/.test(names) &&
  !names
    .slice(1, -1)
    .split(',')
    .some((n) => n.trim() && !/^type\s/.test(n.trim()))

const read = new Map()
/** What a file asks for: with itself, and only when it's needed. */
function asks(file) {
  if (read.has(file)) return read.get(file)
  const code = existsSync(file) ? readFileSync(file, 'utf8') : ''
  const now = [...code.matchAll(STATIC)].filter(([, names = '']) => !onlyTypes(names.trim())).map((m) => m[2])
  const later = [...code.matchAll(LAZY)].filter((m) => !m[1]).map((m) => m[2])
  const files = (names) => [...new Set(names.map((n) => fileOf(n, file)).filter(Boolean))]
  const it = { now: files(now), later: files(later), code }
  read.set(file, it)
  return it
}
/** Everything that comes along with these files. `all`: also what they ask for later. */
function along(files, all = false) {
  const seen = new Set()
  const next = [...files]
  while (next.length) {
    const f = next.pop()
    if (seen.has(f)) continue
    seen.add(f)
    const { now, later } = asks(f)
    next.push(...now, ...(all ? later : []))
  }
  return seen
}

const HOME = ['wallet/app.tsx', 'wallet/guest.tsx', 'extension/index.tsx', 'index.ts'].map((f) =>
  join(UI, 'src', f),
)
/** What makes, changes and sends may have to say something before any page is there. */
const ENGINE = [
  join(CORE, 'src/wallet/index.ts'),
  join(CORE, 'src/wallet/phone.ts'),
  join(CORE, 'src/wallet/sites.ts'),
  join(CORE, 'src/wallet/devices.ts'),
]
const GATE = join(UI, 'src/wallet/gate')

const first = new Set([...along(HOME), ...along(ENGINE, true)])
const under = (dir) =>
  readdirSync(dir, { recursive: true })
    .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))
    .map((f) => join(dir, f))
const isGate = (f) => f.startsWith(`${GATE}/`)
const all = [...under(join(UI, 'src')), ...under(join(CORE, 'src'))].filter((f) => !f.endsWith('/states.tsx'))
const others = all.filter((f) => !isGate(f) && !first.has(f))
// The two share a few parts. Such a part's sentences are in both, so neither waits for the other's.
const now = all.filter((f) => first.has(f))
const later = [...others, ...[...along(others)].filter(isGate)]
const gate = all.filter((f) => isGate(f) || (others.includes(f) && along(all.filter(isGate)).has(f)))
const named = (files) => files.map((f) => `<rootDir>/${relative(ROOT, f)}`)
export const [firstFiles, laterFiles, gateFiles] = [now, later, gate].map(named)

/** Every page that's loaded by itself: with which words, and whether what comes along with it is in them. */
async function check() {
  const { default: ts } = await import('typescript')
  const web = join(ROOT, 'apps/web/src')
  const [front, rest, hack] = [join(web, 'front'), join(web, 'front/rest'), join(web, 'front/hack')]
  const inside = (dir) => (f) => f.startsWith(`${dir}/`)
  const says = {
    wallets: (f) => first.has(f),
    laterWords: (f) => later.includes(f),
    firstWords: (f) => gate.includes(f),
    front: (f) => inside(front)(f) && !inside(rest)(f) && !inside(hack)(f),
    rest: inside(rest),
    hack: inside(hack),
  }
  /** The words' name, or where a page's own are kept. */
  const wordsOf = (arg) => {
    const name = arg?.getText() ?? 'wallets'
    return name in says
      ? name
      : /rest\/locales|\.\/locales\/more/.test(name)
        ? 'rest'
        : /locales\/bounty/.test(name)
          ? 'hack'
          : /locales\/words/.test(name)
            ? 'front'
            : name
  }
  const speaks = (code) => /from '@lingui\/(core|react)\/macro'/.test(code)
  /** What a file loads by itself, and with which words. */
  const loads = (file) => {
    const { code } = asks(file)
    if (!code.includes('import(')) return []
    const found = []
    const walk = (node, words) => {
      if (ts.isCallExpression(node)) {
        if (node.expression.getText() === 'withWords') {
          const with_ = [...words, wordsOf(node.arguments[1])]
          return walk(node.arguments[0], with_)
        }
        const [to] = node.arguments
        if (node.expression.kind === ts.SyntaxKind.ImportKeyword && to && ts.isStringLiteral(to)) {
          const at = fileOf(to.text, file)
          if (at) found.push({ at, words })
        }
      }
      node.forEachChild((n) => walk(n, words))
    }
    walk(ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX), [])
    return found
  }
  const missing = new Map()
  const done = new Set()
  const open = (file, words, from) => {
    const key = `${file} ${[...words].sort()}`
    if (done.has(key)) return
    done.add(key)
    for (const f of along([file])) {
      // Our front page only fetches the wallet ahead. It's opened by its own address.
      if (f.startsWith(front) && f.endsWith('/start.tsx')) continue
      if (speaks(asks(f).code) && ![...words].some((w) => says[w]?.(f)) && !missing.has(f))
        missing.set(
          f,
          `${relative(ROOT, f)}: opened by ${relative(ROOT, from)} with ${[...words].join(' and ') || 'no words'}`,
        )
      for (const page of loads(f)) open(page.at, new Set([...words, ...page.words]), f)
    }
  }
  for (const start of ['apps/web/src/app.tsx', 'apps/extension/src/start.tsx'])
    open(join(ROOT, start), new Set(), join(ROOT, start))
  if (missing.size) {
    console.error(`These would show codes in place of their words:\n${[...missing.values()].join('\n')}`)
    process.exit(1)
  }
  await itsOwn()
  console.log(
    `${done.size} pages checked: each has its words. ${now.length} files speak at first, ${later.length} later.`,
  )
}
/** Every file of sentences is read as the language it's named after, or that whole language would be in English. */
async function itsOwn() {
  const { getCatalogForFile, getCatalogs } = await import('@lingui/cli/api')
  const { getConfig } = await import('@lingui/conf')
  const config = getConfig({ cwd: ROOT })
  const catalogs = await getCatalogs(config)
  for (const { path } of catalogs)
    for (const l of config.locales) {
      const file = relative(ROOT, `${path.replace('{locale}', l)}.po`)
      const taken = getCatalogForFile(file, catalogs)
      if (taken?.locale === l && taken.catalog.path === path) continue
      console.error(`${file} is read as “${taken?.locale}”. Give it a folder of its own.`)
      process.exit(1)
    }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) check()
