/**
 * The types of the pages as the phone puts them together. Metro takes a file of `src/instead` in place of the website's,
 * and the website's own check never sees that: a page then asks the phone's file for something it doesn't have, and it
 * breaks in someone's hand. Here the pages are read with the same files swapped in.
 */
import { existsSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import ts from 'typescript'

const HERE = resolve(import.meta.dirname, '..')
const SHARED = resolve(HERE, '../../packages/ui/src')
const OWN = join(HERE, 'src/instead')

const read = ts.getParsedCommandLineOfConfigFile(
  join(HERE, 'tsconfig.json'),
  {},
  {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic: (d) => {
      throw new Error(ts.flattenDiagnosticMessageText(d.messageText, '\n'))
    },
  },
)
const host = ts.createCompilerHost(read.options)
const plain = ts.createModuleResolutionCache(HERE, (n) => n, read.options)
host.resolveModuleNameLiterals = (names, from, redirected, options) =>
  names.map(({ text }) => {
    if (text.startsWith('.') && /\.tsx?$/.test(text) && from.startsWith(SHARED)) {
      const own = join(OWN, relative(SHARED, resolve(dirname(from), text)))
      if (existsSync(own))
        return { resolvedModule: { resolvedFileName: own, extension: own.endsWith('x') ? '.tsx' : '.ts' } }
    }
    return ts.resolveModuleName(text, from, options, host, plain, redirected)
  })
const program = ts.createProgram(read.fileNames, { ...read.options, noEmit: true }, host)
const wrong = program
  .getSourceFiles()
  .filter((f) => f.fileName.startsWith(SHARED))
  .flatMap((f) => program.getSemanticDiagnostics(f))
if (wrong.length) {
  console.error(ts.formatDiagnosticsWithColorAndContext(wrong, { ...host, getNewLine: () => '\n' }))
  console.error(`${wrong.length} places where a page asks for what the phone's file doesn't have.`)
  process.exit(1)
}
