/** Stops a secret from reaching the public repo or a build people download. Runs on every push. */
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const RULES = {
  'a Stellar secret key': /\bS[A-D][A-Z2-7]{54}\b/,
  'a private key file': /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----/,
  'a GitHub token': /\bgh[pousr]_[A-Za-z0-9]{36,}/,
  'a Google key': /\bAIza[0-9A-Za-z_-]{35}\b/,
  'an API key': /\bsk[-_](?:live|test|proj|ant)[-_][A-Za-z0-9_-]{16,}/,
  'an AWS key': /\bAKIA[0-9A-Z]{16}\b/,
  'a database address with a password': /\bpostgres(?:ql)?:\/\/[^\s:/]+:[^\s@$]{6,}@(?!localhost)/,
}
const walk = (dir) =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true, recursive: true })
        .filter((f) => f.isFile())
        .map((f) => join(f.parentPath, f.name))
    : []

const tracked = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { encoding: 'utf8' })
const files = [
  ...tracked.split('\0').filter(Boolean),
  ...walk('apps/web/dist'),
  ...walk('apps/extension/.output'),
]

let found = 0
for (const file of files.filter((f) => existsSync(f) && !/\.(woff2|png|ico|jpg|apk|zip)$/.test(f))) {
  const text = readFileSync(file, 'utf8')
  for (const [name, rule] of Object.entries(RULES))
    if (rule.test(text)) {
      found++
      // The name of the file only. Printing the match would leak it into the build log.
      console.error(`${file} looks like it holds ${name}`)
    }
}
console.log(found ? `${found} found` : `${files.length} files, no secrets`)
process.exit(found ? 1 : 0)
