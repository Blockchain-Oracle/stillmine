/** How wide each letter of our typeface is, in thousandths of its size, from the font's own file. */
import { readFileSync } from 'node:fs'

/** Every letter our own words are written in. Arabic is in the phone's own typeface. */
const wanted = (c) => (c >= 0x20 && c < 0x250) || (c >= 0x2010 && c <= 0x2044) || (c >= 0x20a0 && c <= 0x20c0)

export function widthsOf(file) {
  const d = readFileSync(file)
  const at = {}
  for (let i = 0; i < d.readUInt16BE(4); i++) {
    const o = 12 + 16 * i
    at[d.toString('latin1', o, o + 4)] = d.readUInt32BE(o + 8)
  }
  const em = d.readUInt16BE(at.head + 18)
  const long = d.readUInt16BE(at.hhea + 34)
  const wide = (glyph) => d.readUInt16BE(at.hmtx + 4 * Math.min(glyph, long - 1))
  const out = {}
  for (let i = 0; i < d.readUInt16BE(at.cmap + 2); i++) {
    const table = at.cmap + d.readUInt32BE(at.cmap + 8 + 8 * i)
    if (d.readUInt16BE(table) !== 4) continue
    const twice = d.readUInt16BE(table + 6)
    const [ends, starts] = [table + 14, table + 16 + twice]
    for (let s = 0; s < twice; s += 2) {
      const [from, to] = [d.readUInt16BE(starts + s), d.readUInt16BE(ends + s)]
      const by = d.readUInt16BE(starts + twice + s)
      const place = starts + 2 * twice + s
      const off = d.readUInt16BE(place)
      for (let c = from; c <= to && c !== 0xffff; c++) {
        if (!wanted(c)) continue
        const raw = off ? d.readUInt16BE(place + off + 2 * (c - from)) : c
        const glyph = raw && (raw + by) & 0xffff
        if (glyph) out[String.fromCharCode(c)] = Math.round((wide(glyph) * 1000) / em)
      }
    }
    return out
  }
  throw new Error(`No letters found in ${file}`)
}
