/** Turns a drawing into a PNG. In a thread of its own: it takes some fifty milliseconds, and no payment waits for that. */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parentPort } from 'node:worker_threads'
import { initWasm, Resvg } from '@resvg/resvg-wasm'

/** Beside this file once everything is packed, and where each was installed until then. */
const files: string[] = import.meta.url.endsWith('.ts')
  ? Object.values((await import('./beside.ts')).BESIDE)
  : ['resvg.wasm', 'geist-500.ttf', 'geist-600.ttf'].map((name) =>
      fileURLToPath(new URL(`./${name}`, import.meta.url)),
    )
const [drawer, ...letters] = files.map((file) => readFileSync(file)) as [Buffer, ...Buffer[]]
await initWasm(drawer as Uint8Array<ArrayBuffer>)

parentPort?.on('message', (svg: string) => {
  const drawn = new Resvg(svg, { font: { fontBuffers: letters, defaultFontFamily: 'Geist' } })
  const png = drawn.render()
  parentPort?.postMessage(png.asPng())
  png.free()
  drawn.free()
})
