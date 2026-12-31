#!/usr/bin/env node
/** How much of the code the tests reach, as a table: node scripts/coverage.mjs <what `pnpm coverage` printed> */
import { readFileSync } from 'node:fs'

const NAMES = {
  'packages/core': 'Core: keys, money, every action',
  'packages/ui': 'Screens',
  'apps/api': 'Server',
  'apps/extension': 'Extension',
  'apps/mobile': 'Phone app',
}
const rows = readFileSync(process.argv[2], 'utf8')
  .split('\n')
  .flatMap((line) => {
    // Node's own runner says lines, branches, functions. Vitest says statements, branches, functions, lines.
    const [, at, all] = /^(\S+) coverage: (?:ℹ )?all files *\|(.*)$/i.exec(line) ?? []
    if (!at) return []
    const n = all.split('|').map((x) => x.trim())
    const [lines, branches, functions] = at === 'packages/ui' ? [n[3], n[1], n[2]] : n
    return [`| ${NAMES[at] ?? at} | ${lines}% | ${branches}% | ${functions}% |`]
  })
if (!rows.length) throw new Error('No package said how much its tests reach.')
console.log(['| | Lines | Branches | Functions |', '|---|---:|---:|---:|', ...rows].join('\n'))
