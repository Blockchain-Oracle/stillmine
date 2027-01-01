/**
 * Proves everything the README says, from a fresh clone, with one command:
 *
 *     node proof/all.mjs
 *
 *   1  the record      asks Stellar about every transaction of one address on Testnet and one on Mainnet, and checks each
 *                      signature on this computer
 *   2  the libraries   installs exactly what the lockfile names
 *   3  the tests       of the wallet, the server, the extension and the phone app
 *   4  the contracts   builds them, holds them against the code that runs on Stellar, and runs their own tests
 *   5  a new address   is made on Testnet, pays with its quantum-safe key, and sees its ordinary one turned down
 *
 * About five minutes the first time. Only Node 24.8 or newer is needed. The contracts also take Rust and Stellar's
 * command-line tool: without those they're skipped, and the end says so. `node proof/all.mjs 1 5` runs only those two,
 * and `--life` adds the long run that the README's transactions came from. It ends with 0 when all of it holds,
 * 1 when something doesn't, and 2 when something was skipped. Nothing here takes a key, an account or real money.
 */
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const CONTRACTS = join(ROOT, 'contracts')
const CORE = join(ROOT, 'packages', 'core')
const logs = mkdtempSync(join(tmpdir(), 'stillmine-'))
const only = process.argv.slice(2).filter((a) => /^\d$/.test(a))

/** One program, its whole output, and how it ended. `undefined`: it isn't on this computer. */
function run(command, args, cwd = ROOT) {
  return new Promise((done) => {
    let out = ''
    const it = spawn(command, args, {
      cwd,
      shell: process.platform === 'win32',
      env: { ...process.env, CI: '1' },
    })
    for (const from of [it.stdout, it.stderr]) from.on('data', (d) => (out += d))
    it.on('error', () => done(undefined))
    it.on('close', (code) => done({ out, good: code === 0 }))
  })
}
const isHere = async (command) => !!(await run(command, ['--version']))?.good
/** The version of pnpm this repository names, with or without one on this computer. */
const { packageManager } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
const pnpm = async (args, cwd) =>
  (await isHere('pnpm')) ? run('pnpm', args, cwd) : run('npx', ['--yes', packageManager, ...args], cwd)

/** Every number that follows or stands before a word, added up. */
const sum = (out, ...words) =>
  words.flatMap((w) => [...out.matchAll(w)]).reduce((all, [, n]) => all + Number(n), 0)

const PARTS = {
  1: {
    name: 'the record',
    async prove() {
      // Both networks at once. Mainnet's only says something when it holds too.
      const both = await Promise.all([[], ['mainnet']].map((on) => run('node', ['proof/check.mjs', ...on])))
      const says = both.map(({ out }, i) => {
        const [right, all] = out.match(/transactions\s+(\d+) of (\d+)/)?.slice(1) ?? []
        const signed = out.match(/quantum-safe signatures\s+(\d+ of \d+)/)?.[1]
        return `${right} of ${all} on ${['Testnet', 'Mainnet'][i]} as the README says, ${signed} signatures real`
      })
      return {
        out: both.map((b) => b.out).join('\n'),
        good: both.every((b) => b.good),
        says: says.join('\n   '),
      }
    },
  },
  2: {
    name: 'the libraries',
    async prove() {
      const ran = await pnpm(['install', '--frozen-lockfile'])
      return { ...ran, says: 'exactly the ones in the lockfile' }
    },
  },
  3: {
    name: 'the tests',
    needs: 2,
    async prove() {
      const ran = await pnpm(['-r', 'test'])
      const [passed, failed] = ['pass', 'fail'].map((w) =>
        sum(ran.out, new RegExp(`ℹ ${w} (\\d+)`, 'g'), new RegExp(`Tests .*?(\\d+) ${w}ed`, 'g')),
      )
      return { ...ran, good: ran.good && passed > 0, says: `${passed} passed, ${failed} failed` }
    },
  },
  4: {
    name: 'the contracts',
    async prove() {
      const lacks = []
      if (!(await isHere('cargo'))) lacks.push('Rust (https://rustup.rs)')
      if (!(await isHere('stellar')))
        lacks.push('Stellar’s command-line tool (https://developers.stellar.org/docs/tools/cli)')
      if (lacks.length) return { skipped: `needs ${lacks.join(' and ')}` }
      const built = await run('stellar', ['contract', 'build'], CONTRACTS)
      if (!built.good) return built
      const wanted = readFileSync(join(CORE, 'src/config/index.ts'), 'utf8')
      const line = {
        ...{ guard: 'GUARD_CODES', factory: 'FACTORY_CODE', rounds: 'ROUNDS_CODE' },
        ...{ margin: 'MARGIN_CODE', pockets: 'POCKETS_CODE' },
      }
      const codes = Object.keys(line).map((name) => {
        const made = readFileSync(join(CONTRACTS, `target/wasm32v1-none/release/${name}.wasm`))
        return { name, code: createHash('sha256').update(made).digest('hex') }
      })
      const others = codes.filter(
        ({ name, code }) => !new RegExp(`${line[name]}[^=]*=[^']*'${code}'`).test(wanted),
      )
      if (others.length)
        return {
          ...built,
          good: false,
          says: `${others.map((o) => o.name).join(' and ')}: another code than on Stellar`,
        }
      const ran = await run('cargo', ['test', '-p', 'tests'], CONTRACTS)
      const passed = sum(ran.out, /(\d+) passed/g)
      const same = codes.map(({ name, code }) => `${name} ${code.slice(0, 8)}…`).join(', ')
      return { ...ran, says: `the same code as on Stellar (${same}), and ${passed} tests passed` }
    },
  },
  5: {
    name: 'a new address',
    needs: 2,
    async prove() {
      const ran = await run('node', ['prove/index.ts', 'T1'], CORE)
      const paid = ran.out.match(/paid from the same address.*?([0-9a-f]{64})/)?.[1]
      const refused = ran.out.match(/the real old key is refused: (\S+)/)?.[1]
      return {
        ...ran,
        good: ran.good && !!paid && refused === 'tx_bad_auth',
        says: `its new key paid, and its ordinary key got ${refused}\n   https://stellar.expert/explorer/testnet/tx/${paid}`,
      }
    },
  },
  6: {
    name: 'a whole life',
    needs: 2,
    async prove() {
      const file = join(ROOT, 'proof', 'testnet.json')
      const before = readFileSync(file)
      const ran = await run('node', ['prove/life.ts'], CORE)
      const after = readFileSync(file)
      // The list in the repository stays the one the README shows.
      writeFileSync(file, before)
      writeFileSync(join(logs, 'testnet.json'), after)
      const { address, rows } = JSON.parse(after)
      return { ...ran, says: `${rows.length} steps by ${address}, listed in ${join(logs, 'testnet.json')}` }
    },
  },
}

const wanted = Object.keys(PARTS).filter((n) =>
  n === '6' ? process.argv.includes('--life') : !only.length || only.includes(n),
)
// What a part needs comes along with it.
for (const n of [...wanted])
  if (PARTS[n].needs && !wanted.includes(`${PARTS[n].needs}`)) wanted.push(`${PARTS[n].needs}`)
wanted.sort()

const results = {}
const begun = Date.now()
async function prove(n) {
  const { name, needs } = PARTS[n]
  const from = Date.now()
  const lost = needs && !results[needs]?.good
  const it = lost ? { skipped: `needs ${PARTS[needs].name}` } : await PARTS[n].prove()
  results[n] = it ?? { good: false, says: 'the program for it isn’t here' }
  const { good, skipped, says, out } = results[n]
  const log = join(logs, `${n}.log`)
  if (out) writeFileSync(log, out)
  const mark = skipped ? '–' : good ? '✓' : '✗'
  const took = `${((Date.now() - from) / 1000).toFixed(0)}s`.padStart(4)
  console.log(`${mark} ${n}  ${name.padEnd(14)} ${took}  ${skipped ? `skipped: ${skipped}` : (says ?? '')}`)
  if (!good && !skipped)
    console.log(`${(out ?? '').trimEnd().split('\n').slice(-15).join('\n')}\n   All of it: ${log}`)
}

console.log(`Proving ${wanted.length} things. What each one prints is kept in ${logs}\n`)
// Reading and installing at once, then the rest: the tests have the computer to themselves.
await Promise.all(['1', '2'].filter((n) => wanted.includes(n)).map(prove))
if (wanted.includes('3')) await prove('3')
await Promise.all(['4', '5', '6'].filter((n) => wanted.includes(n)).map(prove))

const ends = Object.values(results)
const minutes = ((Date.now() - begun) / 60_000).toFixed(1)
const [wrong, left] = [ends.some((r) => !r.good && !r.skipped), ends.filter((r) => r.skipped).length]
const says = wrong
  ? 'Something does not hold.'
  : left
    ? `What ran holds. ${left} skipped.`
    : 'Everything holds.'
console.log(`\n${says} ${minutes} minutes.`)
process.exit(wrong ? 1 : left ? 2 : 0)
