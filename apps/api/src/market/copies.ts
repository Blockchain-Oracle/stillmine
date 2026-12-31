/**
 * What nobody could give back is copied whole every hour, onto a disk that only holds copies: payments under way, and
 * the record the free servers forget. The messages aren't: that file says more about people than anything else.
 */
import { createReadStream, createWriteStream, existsSync, readdirSync, rmSync } from 'node:fs'
import { mkdir, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { pipeline } from 'node:stream/promises'
import { createGzip } from 'node:zlib'
import { log } from '../log.ts'
import { FILE } from '../settings.ts'
import { FILES } from './store.ts'

const PLACE = process.env.COPIES
/** A post somebody deleted has to be gone from the copies too. */
const KEPT = 7 * 86_400_000
const WHAT = { stillmine: FILE, record: FILES.record }
const END = '.db.gz'

export async function copy(now = Date.now()) {
  if (!PLACE) return
  await mkdir(PLACE, { recursive: true })
  for (const [name, file] of Object.entries(WHAT)) {
    if (!existsSync(file)) continue
    const at = join(PLACE, `${name}-${new Date(now).toISOString().slice(0, 13)}`)
    if (existsSync(at + END)) continue
    const raw = `${at}.raw`
    rmSync(raw, { force: true })
    const from = new DatabaseSync(file, { readOnly: true, timeout: 5_000 })
    from.prepare('vacuum into ?').run(raw)
    from.close()
    const copied = new DatabaseSync(raw, { readOnly: true })
    const whole = copied.prepare('pragma quick_check').get()?.quick_check
    copied.close()
    if (whole !== 'ok') throw new Error(`The copy of ${name} isn't whole: ${whole}`)
    await pipeline(createReadStream(raw), createGzip(), createWriteStream(`${raw}.gz`))
    await rename(`${raw}.gz`, at + END)
    rmSync(raw)
    log('copied', { what: name })
  }
  for (const f of readdirSync(PLACE)) {
    const day = /-(\d{4}-\d\d-\d\dT\d\d)\.db\.gz$/.exec(f)?.[1]
    if (day && now - Date.parse(`${day}:00Z`) > KEPT) rmSync(join(PLACE, f))
  }
}
