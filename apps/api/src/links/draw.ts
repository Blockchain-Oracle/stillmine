/** Asks for a picture, one after the other, from a thread that's only there while pictures are asked for. */
import { fileURLToPath } from 'node:url'
import { Worker } from 'node:worker_threads'

const PROGRAM = import.meta.url.endsWith('.ts') ? 'drawing.ts' : 'drawing.js'
/** One takes some fifty milliseconds. The first waits for the thread and its letters too. */
const LATE = 8_000
const RESTS = 60_000
/** Past this many somebody is only making us work. */
const MOST = 40

let thread: Worker | undefined
let rests: NodeJS.Timeout | undefined
let last: Promise<unknown> = Promise.resolve()
let waiting = 0
const stop = () => {
  void thread?.terminate()
  thread = undefined
}

const one = (svg: string) =>
  new Promise<Buffer>((done, failed) => {
    clearTimeout(rests)
    thread ??= new Worker(fileURLToPath(new URL(`./${PROGRAM}`, import.meta.url)))
    const it = thread
    const comes = (png: Uint8Array) => ends(() => done(Buffer.from(png)))
    const breaks = (why: unknown) =>
      ends(() => {
        stop()
        failed(why instanceof Error ? why : new Error('The drawing stopped'))
      })
    const late = setTimeout(() => breaks(new Error('The picture took too long')), LATE)
    // Only these: Node listens to it for itself too, and without that no second picture would come.
    const all = { message: comes, error: breaks, exit: breaks }
    const ends = (then: () => void) => {
      clearTimeout(late)
      for (const [name, f] of Object.entries(all)) it.off(name, f)
      then()
      rests = setTimeout(stop, RESTS).unref()
    }
    for (const [name, f] of Object.entries(all)) it.on(name, f)
    it.unref()
    it.postMessage(svg)
  })

export function draw(svg: string): Promise<Buffer> {
  if (waiting >= MOST) return Promise.reject(new Error('Too many pictures'))
  waiting++
  const next = last.then(() => one(svg)).finally(() => waiting--)
  last = next.catch(() => undefined)
  return next
}
